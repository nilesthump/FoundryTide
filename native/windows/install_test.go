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
