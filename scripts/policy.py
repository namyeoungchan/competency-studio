from pathlib import Path
import json
import re
import sys

root = Path(__file__).resolve().parents[1]
errors = []


def require(condition, message):
    if not condition:
        errors.append(message)


for name in [
    "backend/gradlew", "backend/gradle/wrapper/gradle-wrapper.jar",
    "backend/gradle.lockfile", "backend/gradle/wrapper/gradle-wrapper.properties",
    "frontend/package-lock.json", "frontend/tsconfig.json",
]:
    require((root / name).is_file(), f"Missing {name}")

wrapper = root / "backend/gradle/wrapper/gradle-wrapper.properties"
if wrapper.exists():
    require(re.search(r"^distributionSha256Sum=[0-9a-fA-F]{64}$", wrapper.read_text(), re.M),
            "Set distributionSha256Sum to the official Gradle ZIP checksum")

package = root / "frontend/package.json"
if package.is_file():
    data = json.loads(package.read_text())
    deps = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
    for dep in ("react", "react-dom", "typescript", "vite", "eslint", "prettier"):
        require(dep in deps, f"Declare frontend dependency {dep}")
    for script in ("format:check", "lint", "typecheck", "test", "build"):
        require(data.get("scripts", {}).get(script), f"Define npm script {script}")
else:
    errors.append("Missing frontend/package.json")

for path in (root / ".github/workflows").glob("*"):
    if path.suffix not in (".yaml", ".yml"):
        continue
    for line in path.read_text().splitlines():
        match = re.match(r"""^\s*(?:-\s*)?uses:\s*['"]?([^\s'"#]+)""", line)
        if match and not match[1].startswith("./"):
            require(re.fullmatch(r"[^@]+@[a-fA-F0-9]{40}", match[1]),
                    f"{path.name}: pin {match[1]} to a full commit SHA")
if errors:
    sys.exit("\n".join(errors))
print("Repository policy passed")
