package main

import (
	"bytes"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// Match the browser's file URL on every launch, independent of the EXE path.
func winURL(path string) string {
	u := url.URL{Scheme: "file", Path: "/" + strings.ReplaceAll(path, `\`, "/")}
	return u.String()
}

// Replace only changed assets. A failed write cannot truncate an installed file.
// Profile files live alongside this tree and are never touched by this function.
func install(source fs.FS, dir string) error {
	return fs.WalkDir(source, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		target := filepath.Join(dir, filepath.FromSlash(name))
		if d.IsDir() {
			return os.MkdirAll(target, 0700)
		}
		data, err := fs.ReadFile(source, name)
		if err != nil {
			return err
		}
		if prior, e := os.ReadFile(target); e == nil && bytes.Equal(data, prior) {
			return nil
		}
		t, err := os.CreateTemp(filepath.Dir(target), ".update-")
		if err != nil {
			return err
		}
		defer os.Remove(t.Name())
		_, err = t.Write(data)
		closeErr := t.Close()
		if err != nil {
			return err
		}
		if closeErr != nil {
			return closeErr
		}
		return os.Rename(t.Name(), target)
	})
}
