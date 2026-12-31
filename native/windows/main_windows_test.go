package main

import (
	"bytes"
	"context"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

// Tests run in Windows with web/ copied next to main_windows.go. Neither test
// opens the default system browser or reads an existing game profile.
func TestWindowsLaunch(t *testing.T) {
	temp := filepath.Join(t.TempDir(), "潮汐 #1")
	t.Setenv("LOCALAPPDATA", temp)
	t.Setenv("ProgramFiles", temp)
	t.Setenv("ProgramFiles(x86)", temp)
	edge := filepath.Join(temp, "Microsoft", "Edge", "Application", "msedge.exe")
	if err := os.MkdirAll(filepath.Dir(edge), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(edge, nil, 0600); err != nil {
		t.Fatal(err)
	}
	root := filepath.Join(temp, "FoundryTide")
	profile := filepath.Join(root, "profile", "Edge")
	index := filepath.Join(root, "web", "index.html")
	calls := 0
	start := func(cmd *exec.Cmd) error {
		calls++
		if cmd.Path != edge || !slices.Contains(cmd.Args, "--user-data-dir="+profile) || !slices.Contains(cmd.Args, "--app="+winURL(index)) {
			t.Fatalf("unexpected browser command: %q", cmd.Args)
		}
		return nil
	}
	fail := func(string) error { return fmt.Errorf("unexpected fallback") }
	if err := launch(start, fail); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(profile, 0700); err != nil {
		t.Fatal(err)
	}
	marker := filepath.Join(profile, "test-save")
	if err := os.WriteFile(marker, []byte("retained"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(index, []byte("outdated entry"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := launch(start, fail); err != nil {
		t.Fatal(err)
	}
	if calls != 2 {
		t.Fatalf("expected two browser launches, got %d", calls)
	}
	if data, err := os.ReadFile(marker); err != nil || string(data) != "retained" {
		t.Fatalf("save changed: %q, %v", data, err)
	}
	assets := 0
	err := fs.WalkDir(contents, "web", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		assets++
		expected, err := contents.ReadFile(path)
		if err != nil {
			return err
		}
		installed, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(path)))
		if err != nil {
			return err
		}
		if !bytes.Equal(installed, expected) {
			return fmt.Errorf("wrong installed file: %s", path)
		}
		return nil
	})
	if err != nil || assets == 0 {
		t.Fatalf("checked %d embedded assets: %v", assets, err)
	}
	t.Logf("verified %d installed assets and retained profile", assets)
}

// Optional CI smoke. Run the installed game with the selected browser in
// headless mode, replacing only the GUI window flag with its corresponding URL.
func TestWindowsHeadlessClient(t *testing.T) {
	if os.Getenv("FT_WINDOWS_BROWSER") != "1" {
		t.Skip("set FT_WINDOWS_BROWSER=1 to run an installed Windows browser")
	}
	temp := t.TempDir()
	t.Setenv("LOCALAPPDATA", temp)
	var failures []string
	deadline, stop := context.WithTimeout(context.Background(), 90*time.Second)
	defer stop()
	start := func(cmd *exec.Cmd) error {
		ctx, cancel := context.WithTimeout(deadline, 40*time.Second)
		defer cancel()
		app := cmd.Args[len(cmd.Args)-1]
		url, ok := strings.CutPrefix(app, "--app=")
		if !ok || !strings.HasPrefix(url, "file:///") {
			t.Fatalf("unrecognized app URL: %q", app)
		}
		args := append([]string{}, cmd.Args[1:len(cmd.Args)-1]...)
		args = append(args, "--headless", "--disable-gpu", "--disable-webgl", "--disable-sync", "--disable-extensions",
			"--window-size=1280,720", "--virtual-time-budget=1300", "--dump-dom", url)
		headless := exec.CommandContext(ctx, cmd.Path, args...)
		headless.Dir = temp
		headless.WaitDelay = 4 * time.Second
		// Stop only this test's process tree if a browser hangs before producing a DOM.
		headless.Cancel = func() error {
			kill, done := context.WithTimeout(context.Background(), 4*time.Second)
			defer done()
			taskkill := filepath.Join(os.Getenv("SystemRoot"), "System32", "taskkill.exe")
			if err := exec.CommandContext(kill, taskkill, "/PID", fmt.Sprint(headless.Process.Pid), "/T", "/F").Run(); err == nil {
				return nil
			}
			return headless.Process.Kill()
		}
		dom, err := headless.Output()
		if err == nil && bytes.Contains(dom, []byte(`data-render="cpu"`)) && bytes.Contains(dom, []byte("01 / 36")) {
			t.Logf("verified first order in %s with isolated local assets", filepath.Base(cmd.Path))
			return nil
		}
		msg := fmt.Sprintf("%s: %v, %d DOM bytes", filepath.Base(cmd.Path), err, len(dom))
		failures = append(failures, msg)
		return fmt.Errorf("%s", msg)
	}
	err := launch(start, func(string) error { return fmt.Errorf("no working Edge/Chrome: %v", failures) })
	if err != nil {
		t.Fatal(err)
	}
}
