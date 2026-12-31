package main

import (
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"
)

func TestInstall(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "潮汐 工厂", "web")
	source := fstest.MapFS{
		"index.html":   {Data: []byte("v1")},
		"vendor/引擎.js": {Data: []byte("engine")},
	}
	if err := install(source, dir); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(dir, "vendor", "引擎.js")
	anchor := time.Unix(1600000000, 0)
	if err := os.Chtimes(file, anchor, anchor); err != nil {
		t.Fatal(err)
	}
	profile := filepath.Join(dir, "..", "profile")
	if err := os.WriteFile(profile, []byte("save"), 0600); err != nil {
		t.Fatal(err)
	}
	source["index.html"].Data = []byte("v2")
	if err := install(source, dir); err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]string{profile: "save", file: "engine", filepath.Join(dir, "index.html"): "v2"} {
		got, err := os.ReadFile(path)
		if err != nil || string(got) != want {
			t.Errorf("after update: %s = %q / %v", path, got, err)
		}
	}
	fi, err := os.Stat(file)
	if err != nil || !fi.ModTime().Equal(anchor) {
		t.Error("unchanged asset rewritten")
	}
}

func TestWinURL(t *testing.T) {
	got := winURL(`C:\工 A\#bar%\index.html`)
	want := "file:///C:/%E5%B7%A5%20A/%23bar%25/index.html"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestRejectedUpdateKeepsPreviousInstallation(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "web")
	before := fstest.MapFS{
		"index.html": {Data: []byte("old entry")},
		"app.js":     {Data: []byte("old code")},
	}
	if err := install(before, dir); err != nil {
		t.Fatal(err)
	}
	after := fstest.MapFS{
		"index.html": {Data: []byte("new entry")},
		"app.js":     {Data: []byte("new code")},
		"z.js":       {Data: []byte("new dependency")},
	}
	calls := 0
	err := stageInstall(after, dir, func(src, dst string) error {
		calls++
		if filepath.Base(dst) == "index.html" {
			return os.ErrPermission
		}
		return os.Rename(src, dst)
	})
	if err == nil || calls != 3 {
		t.Fatalf("commit did not fail last: %v after %d", err, calls)
	}
	for name, old := range before {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil || string(data) != string(old.Data) {
			t.Fatalf("restored %s = %q, %v", name, data, err)
		}
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != len(before) {
		t.Fatalf("leftover files: %v, %v", files, err)
	}
	if err = install(after, dir); err != nil {
		t.Fatal(err)
	}
}

func TestUnwritablePathPreventsPartialUpdate(t *testing.T) {
	dir := t.TempDir()
	first := filepath.Join(dir, "app.js")
	if err := os.WriteFile(first, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(dir, "z.js"), 0700); err != nil {
		t.Fatal(err)
	}
	source := fstest.MapFS{
		"app.js": {Data: []byte("new")},
		"z.js":   {Data: []byte("blocked")},
	}
	if install(source, dir) == nil {
		t.Fatal("unexpected success")
	}
	data, err := os.ReadFile(first)
	if err != nil || string(data) != "old" {
		t.Fatalf("changed before staging completed: %q, %v", data, err)
	}
}
