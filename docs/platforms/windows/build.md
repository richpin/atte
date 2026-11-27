# Windows 로컬 빌드

Windows 11 x64용 개발 중 설치 파일을 Apple Silicon Mac에서 생성한다. 교차 빌드에 사용하는 LLVM은 macOS 14 이상에서 실행된다. Windows에서 직접 개발하려면 [개발 환경 설정](../../development.md)을 따른다.

## macOS 준비

[개발 환경 설정](../../development.md)을 마친 뒤 Windows 교차 빌드 환경을 준비한다. mise가 [저장소의 Aqua 레지스트리](../../../.mise/aqua-registry.yaml)에서 LLVM·LLD, NSIS, cargo-xwin을 가져오고 Rust에 Windows MSVC 타깃을 설치한다. NSIS 3.13은 Electron Builder의 Apple Silicon용 번들에 포함되어 있다. 첫 교차 빌드에서 cargo-xwin은 지정된 Windows SDK·CRT를, Tauri는 번들 도구를 내려받는다. [NSIS 번들](https://github.com/electron-userland/electron-builder-binaries/releases/tag/nsis%402.0.4), [Tauri 교차 빌드 절차](https://v2.tauri.app/distribute/windows-installer/#build-windows-apps-on-linux-and-macos)

```sh
mise -E windows-cross trust mise.windows-cross.toml
mise -E windows-cross run setup:windows-cross
mise -E windows-cross run build:windows-cross
```

기본 Tauri 설정에 `tauri.windows.conf.json`이 자동 병합되어 NSIS를 사용한다. MSI는 생성하지 않는다. 산출물 위치는 다음과 같다.

- 앱: `src-tauri/target/x86_64-pc-windows-msvc/release/atte.exe`
- 설치 파일: `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Atte_<version>_x64-setup.exe`

updater 서명과 manifest를 포함한 배포 파일은 [Windows 배포](../../releases/windows.md) 절차로 생성한다. Windows 코드 서명과 GitHub Releases 공개도 해당 문서를 따른다.

## 구현 경계

- Registry의 `windows-x86_64` 바이너리와 npm 배포를 선택한다. npm 자체는 시스템 `node.exe`와 같은 디렉터리의 npm JS entrypoint를 Node.js로 실행한다. 설치된 에이전트는 npm이 만든 `.bin/<명령>.cmd`를 Rust 표준 프로세스 실행기로 실행하고 호환 Node를 PATH에 제공한다. 네이티브·래퍼 구분은 [에이전트 실행 규칙](../../features/agent-execution.md)을 따른다. 호환 런타임이 없으면 공식 Node.js v24.21.0 win-x64 ZIP을 SHA-256 검증 후 배치한다.
- 에이전트, 인증 프로브, 설치 명령과 Skills CLI를 일시 중단 상태로 Windows Job Object에 넣은 뒤 실행한다. Job에서 breakaway를 허용하지 않으며, 강제 중지와 guard 소멸 시 자손도 종료한다. 런타임 관리자도 Job 핸들을 보존하며, task 취소 뒤에도 Job 전체 종료를 확인하고 확인 실패 시 기존 설치본을 유지해 재시도한다. macOS의 process group·libproc 자손 정리는 유지한다.
- 파일 읽기는 말단 링크·reparse point를 거부하는 핸들을 사용하고, 파일 이동은 기존 대상을 원자적으로 거부한다. Git for Windows의 UTF-8 경로를 검증하며 변환할 수 없는 출력을 다른 경로로 대체하지 않는다.

## Windows 실제 환경의 후속 검증

이 단계의 산출물은 개발 중인 미서명 빌드다. Windows 인증 터미널, 알림, 외부 앱 연동, WebView2 탐색과 OS 단축키는 구현했으며 동작과 실제 환경 점검 절차는 [Windows 작업 흐름](workflows.md)에 기록한다. 앱 업데이트·배포 절차는 [Windows 배포](../../releases/windows.md)를 따른다. Windows 앱과 테스트를 실제 실행한 것으로 간주하지 않는다.

실제 환경에서 설치·실행·재시작, Claude/Codex 설치·인증·대화·재개·중지, Job 자손 종료, 공백·한글 Windows 경로, 링크·junction 보호, 파일 이동의 덮어쓰기 거부, Git/worktree와 저장 데이터 유지를 확인한다. macOS에서 Windows 테스트를 실행한 것으로 기록하지 않는다.

## 로컬 검증 기록

2026-11-05 macOS Apple Silicon에서 cargo-xwin 0.23.1, LLVM/LLD 23.1.5, NSIS 3.13으로 Windows x64 실행 파일과 NSIS 설치 파일을 생성했다. bundled SQLite와 TLS 암호화 네이티브 의존성도 실제 컴파일했다. macOS ARM64 앱 번들 빌드도 통과했다.

`pnpm validate`는 63개 파일의 516개 테스트를 통과했다. `scripts/validate-rust.sh`의 포맷·전체 대상 타입 검사·Clippy·전체 Rust 테스트는 372개 통과, 기존 제외 8개였다. `cargo xwin check --target x86_64-pc-windows-msvc --all-targets --locked`로 Windows 앱과 테스트 코드를 컴파일했으며, Windows용 테스트 실행과 앱 실행은 검증하지 않았다.

## 핵심 작업 흐름 구현 후 재검증 (2026-11-05)

Windows 인증 콘솔·알림·외부 앱·WebView2·단축키와 worktree/복원 경로를 구현한 뒤 다음을 검증했다.

- `pnpm validate`: 정적 검사·FSD·TypeScript와 63개 파일의 518개 테스트 통과.
- `scripts/validate-rust.sh`: 포맷·전체 대상 타입 검사·Clippy 통과, Rust 테스트 373개 통과와 기존 제외 8개.
- `cargo xwin check --target x86_64-pc-windows-msvc --all-targets --locked` 및 `cargo xwin clippy --target x86_64-pc-windows-msvc --all-targets --all-features --locked -- -D warnings` 통과. Windows 전용 콘솔 인증·단축키 테스트도 컴파일했으나 실행하지 않았다.
- 최종 Windows release 실행 파일 생성과 NSIS 설치 파일 재생성, macOS ARM64 `Atte.app` 번들 생성 통과. NSIS helper 다운로드의 일시 DNS 실패 뒤 `pnpm tauri bundle --target x86_64-pc-windows-msvc --bundles nsis`로 포장 단계를 재시도했다. 실행 파일의 NSIS bundle marker가 보존되어 있음을 확인했다. Windows CRT PDB가 없는 교차 링크 경고는 남으며 Windows 실행 결과를 뜻하지 않는다.
- 두 축 코드 리뷰의 지적을 수정한 뒤 Standards 0건, Spec 0건으로 재검토했다.

설치 파일은 `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Atte_0.1.0_x64-setup.exe` (7.91 MiB, 미서명)다. SHA-256: `3c2003ada1fe62aac1fbeb0c451dadce47558016da67b45c0caf98062d1e60c0`.

Windows 앱·테스트의 실제 실행은 아직 하지 않았다. [실환경 점검표](workflows.md)의 모든 항목과 두 버전 간 앱 업데이트·코드 서명 준비는 후속 작업이다.
