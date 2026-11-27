import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(import.meta.dirname, "..");
const manifest = join(root, "src-tauri", "Cargo.toml");
const target = "x86_64-pc-windows-msvc";

function fail(message: string): never {
  throw new Error(message);
}

function run(command: string, args: string[], label: string, quiet = false): string {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: quiet ? "pipe" : "inherit",
  });
  // Captured signing output is never included in errors.
  if (result.error || result.status !== 0) {
    fail(`${label} failed. Check docs/platforms/windows/build.md and docs/releases/windows.md.`);
  }
  return result.stdout ?? "";
}

if (process.platform !== "win32" || process.arch !== "x64") {
  fail("Run this build on Windows with x64 Node.js. See docs/platforms/windows/build.md.");
}

const [mode, ...extra] = process.argv.slice(2);
if (extra.length || (mode !== undefined && mode !== "--local" && mode !== "--stable")) {
  fail("Usage: pnpm build:windows or pnpm release:windows [--stable]");
}

// Run the CLI entry point directly to pass paths and JSON without a Windows shell.
const tauri = fileURLToPath(import.meta.resolve("@tauri-apps/cli/tauri.js"));
function runTauri(args: string[], quiet = false): void {
  run(process.execPath, [tauri, ...args], `Tauri ${args[0]}`, quiet);
}

const build = ["build", "--target", target, "--bundles", "nsis"];
if (mode === "--local") {
  runTauri([...build, "--", "--locked"]);
  process.exit(0);
}

const stable = mode === "--stable";
const envFile = join(root, ".env.release.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const keyPath = process.env.ATTE_UPDATER_PUBLIC_KEY_PATH;
const privateKey = process.env.TAURI_SIGNING_PRIVATE_KEY;
if (!keyPath || !privateKey) {
  fail("Set ATTE_UPDATER_PUBLIC_KEY_PATH and TAURI_SIGNING_PRIVATE_KEY in .env.release.local. See .env.release.example.");
}

const publicKey = readFileSync(keyPath, "utf8").trim();
if (!publicKey) fail("Updater public key is empty.");
process.env.TAURI_SIGNING_PRIVATE_KEY = existsSync(privateKey) ? readFileSync(privateKey, "utf8").trim() : privateKey;

const config = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
const version: string = config.version;
const packageVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const cargoVersion = readFileSync(manifest, "utf8").match(/^version = "([^"]+)"/m)?.[1];
if (!/^\d+\.\d+\.\d+$/.test(version) || version !== packageVersion || version !== cargoVersion) {
  fail("Align package.json, Cargo.toml and Tauri on a stable numeric version.");
}

const { target_directory: targetDirectory } = JSON.parse(
  run("cargo", ["metadata", "--manifest-path", manifest, "--format-version", "1", "--no-deps", "--locked"], "Cargo metadata", true),
);
const bundle = join(targetDirectory, target, "release", "bundle", "nsis");
const tag = stable ? `v${version}` : `windows-v${version}`;
const endpoint = stable
  ? "https://github.com/richpin/atte/releases/latest/download/latest.json"
  : "https://github.com/richpin/atte/releases/download/windows-preview/preview.json";
const releaseConfig = JSON.stringify({
  bundle: { createUpdaterArtifacts: true },
  plugins: { updater: { pubkey: publicKey, endpoints: [endpoint] } },
});

const startedAt = Date.now();
console.log(`Building Windows ${stable ? "stable candidate" : "preview"} with updater signing.`);
runTauri([...build, "--config", releaseConfig, "--", "--locked"]);

const installers = readdirSync(bundle).filter(
  (name) => name.endsWith("-setup.exe") && statSync(join(bundle, name)).mtimeMs >= startedAt - 2000,
);
if (installers.length !== 1) fail(`Expected one newly generated NSIS Setup.exe in ${bundle}.`);
const [name] = installers;
const installer = join(bundle, name);
// Bind the signature to the app version independently of the bundler.
runTauri(["signer", "sign", "--app-version", version, installer], true);

const signature = readFileSync(`${installer}.sig`, "utf8").trim();
const channel = stable ? "stable" : "preview";
const destination = join(root, ".scratch", "releases", "windows", channel, version);
mkdirSync(destination, { recursive: true });
copyFileSync(installer, join(destination, name));
copyFileSync(`${installer}.sig`, join(destination, `${name}.sig`));

const metadataName = stable ? "update-windows.json" : "preview.json";
const metadata = {
  channel,
  version,
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": { url: `https://github.com/richpin/atte/releases/download/${tag}/${name}`, signature },
  },
};
writeFileSync(join(destination, metadataName), `${JSON.stringify(metadata, null, 2)}\n`);
const sha256 = createHash("sha256").update(readFileSync(installer)).digest("hex");
writeFileSync(join(destination, "SHA256SUMS"), `${sha256}  ${name}\n`);
console.log(`Local release files: ${destination}\nSHA-256: ${sha256}\nFollow docs/releases/windows.md for validation and manual publication.`);
