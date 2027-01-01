import getpass, subprocess, sys
if not sys.stdin.isatty():
    sys.exit("Interactive console required")
secret = getpass.getpass("DeepSeek key (hidden): ")
if not secret.strip():
    sys.exit("Cancelled")
script = "scripts/probe-browser.cjs" if sys.argv[1:] == ["--browser"] else "scripts/probe-vision.mjs"
result = subprocess.run(["node", script, *sys.argv[1:]], input=secret.encode("utf8"))
sys.exit(result.returncode)
