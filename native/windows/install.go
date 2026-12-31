package main

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// Match the browser's file URL on every launch, independent of the EXE path.
func winURL(path string) string {
	u := url.URL{Scheme: "file", Path: "/" + strings.ReplaceAll(path, `\`, "/")}
	return u.String()
}

// Validate and stage all changed assets before touching the previous installation.
// Keep the browser entry point last. The sibling browser profile remains untouched.
func install(source fs.FS, dir string) error {
	return stageInstall(source, dir, os.Rename)
}

func stageInstall(source fs.FS, dir string, publish func(string, string) error) error {
	type change struct {
		target, next, backup string
	}
	var pending []change
	staging := ""
	keepBackup := false
	defer func() {
		if staging != "" && !keepBackup {
			_ = os.RemoveAll(staging)
		}
	}()
	err := fs.WalkDir(source, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		target := filepath.Join(dir, filepath.FromSlash(name))
		info, err := os.Lstat(target)
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		if d.IsDir() {
			if info == nil {
				return os.MkdirAll(target, 0700)
			}
			if !info.IsDir() {
				return fmt.Errorf("%s 不是游戏目录", target)
			}
			return nil
		}
		data, err := fs.ReadFile(source, name)
		if err != nil {
			return err
		}
		var prior []byte
		if info != nil {
			if !info.Mode().IsRegular() {
				return fmt.Errorf("%s 不是普通资源文件", target)
			}
			prior, err = os.ReadFile(target)
			if err != nil {
				return err
			}
			if bytes.Equal(data, prior) {
				return nil
			}
		}
		if staging == "" {
			staging, err = os.MkdirTemp(dir, ".ft-stage-")
			if err != nil {
				return err
			}
		}
		// Preserve relative paths so an interrupted rollback has readable backups.
		c := change{target: target, next: filepath.Join(staging, "new", filepath.FromSlash(name))}
		if err = os.MkdirAll(filepath.Dir(c.next), 0700); err != nil {
			return err
		}
		if err = os.WriteFile(c.next, data, 0600); err != nil {
			return err
		}
		if info != nil {
			c.backup = filepath.Join(staging, "old", filepath.FromSlash(name))
			if err = os.MkdirAll(filepath.Dir(c.backup), 0700); err != nil {
				return err
			}
			if err = os.WriteFile(c.backup, prior, 0600); err != nil {
				return err
			}
		}
		pending = append(pending, c)
		return nil
	})
	if err != nil {
		return err
	}
	entry := filepath.Join(dir, "index.html")
	if i := slices.IndexFunc(pending, func(c change) bool { return c.target == entry }); i >= 0 {
		last := len(pending) - 1
		pending[i], pending[last] = pending[last], pending[i]
	}
	for i, c := range pending {
		if err := publish(c.next, c.target); err != nil {
			for j := i - 1; j >= 0; j-- {
				old := pending[j]
				var undo error
				if old.backup == "" {
					undo = os.Remove(old.target)
				} else {
					undo = os.Rename(old.backup, old.target)
				}
				if undo != nil {
					keepBackup = true
					err = errors.Join(err, fmt.Errorf("回滚失败，备份保留在 %s: %w", staging, undo))
				}
			}
			return err
		}
	}
	return nil
}
