package main

import (
	"embed"
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

//go:embed all:web
var contents embed.FS

var shellExecute = syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
var messageBox = syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")

func startDetached(cmd *exec.Cmd) error {
	if err := cmd.Start(); err != nil {
		return err
	}
	_ = cmd.Process.Release()
	return nil
}

// Keep the OS calls separate so the installer and the exact browser command
// can be exercised in a temporary profile without opening a developer's desktop.
func launch(start func(*exec.Cmd) error, fallback func(string) error) error {
	local, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	root := filepath.Join(local, "FoundryTide")
	files, err := fs.Sub(contents, "web")
	if err != nil {
		return err
	}
	dir := filepath.Join(root, "web")
	if err = install(files, dir); err != nil {
		return err
	}
	index := filepath.Join(dir, "index.html")
	locations := []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), local}
	for _, app := range []struct{ path, profile string }{
		{`Microsoft\Edge\Application\msedge.exe`, "Edge"},
		{`Google\Chrome\Application\chrome.exe`, "Chrome"},
	} {
		for _, base := range locations {
			if !filepath.IsAbs(base) {
				continue
			}
			browser := filepath.Join(base, app.path)
			if _, err := os.Stat(browser); err != nil {
				continue
			}
			cmd := exec.Command(browser,
				"--user-data-dir="+filepath.Join(root, "profile", app.profile),
				"--no-first-run", "--no-default-browser-check", "--disable-background-networking",
				"--app="+winURL(index))
			if start(cmd) == nil {
				return nil
			}
		}
	}
	return fallback(index)
}

func openDefault(index string) error {
	// Use the Windows default HTML handler without invoking a command shell.
	target, err := syscall.UTF16PtrFromString(index)
	if err != nil {
		return err
	}
	result, _, _ := shellExecute.Call(0, 0, uintptr(unsafe.Pointer(target)), 0, 0, 1)
	if result <= 32 {
		return errors.New("请安装支持 WebGL 的 Edge 或 Chrome，再次打开游戏。")
	}
	return nil
}

func main() {
	if err := launch(startDetached, openDefault); err != nil {
		title, _ := syscall.UTF16PtrFromString("潮汐铸造 · Foundry Tide")
		msg, _ := syscall.UTF16PtrFromString("启动失败。\n" + err.Error())
		messageBox.Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 16)
	}
}
