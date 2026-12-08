import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";

const { values } = parseArgs({
  options: { python: { type: "string" }, runtime: { type: "string" } },
});
const root = fileURLToPath(new URL("../", import.meta.url));
const python = values.python || process.env.DOCLING_SETUP_PYTHON || "python3";
const runtime = path.resolve(
  values.runtime || path.join(root, ".venv-docling"),
);
function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: false });
  if (result.error || result.status !== 0) {
    console.error(
      "Setup Docling gagal. Gunakan Python 3.12+ melalui --python /path/to/python.",
    );
    process.exit(result.status || 1);
  }
}
run(python, [
  "-c",
  "import sys; assert sys.version_info >= (3, 12), 'Python 3.12+ diperlukan'",
]);
run(python, ["-m", "venv", runtime]);
const executable = path.join(
  runtime,
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
run(executable, [
  "-m",
  "pip",
  "install",
  "--disable-pip-version-check",
  "-r",
  path.join(root, ".agents/skills/docling/scripts/requirements.txt"),
]);
run(executable, [
  path.join(root, ".agents/skills/docling/scripts/convert_text.py"),
  "--check",
]);
console.log("Runtime Docling siap:", executable);
