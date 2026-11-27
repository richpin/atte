# 개발 환경

Apple Silicon macOS와 Windows 11 x64에서 같은 mise 설정으로 Atte를 개발할 수 있다. macOS는 기본 개발·배포 환경이며 Windows는 [미리보기 검증](platforms/windows/validation.md) 단계다.

## 최초 준비

- 공통으로 [mise 2026.11.10 이상](https://mise.jdx.dev/installing-mise.html)과 Git을 설치한다.
- macOS에서는 Node.js 개발 도구에 macOS 13.5 이상이 필요하다. Xcode Command Line Tools를 `xcode-select --install`로 설치한다. 서명 및 공증용 빌드에는 전체 Xcode가 필요하다. [Tauri macOS 요구 사항](https://v2.tauri.app/start/prerequisites/#macos)
- Windows에서는 Git for Windows, Microsoft C++ Build Tools의 **Desktop development with C++** 워크로드와 Windows SDK, Microsoft Edge WebView2 Runtime을 설치한다. [Tauri Windows 요구 사항](https://v2.tauri.app/start/prerequisites/#windows)

저장소를 내려받고 `develop` 브랜치의 루트에서 실행한다.

```sh
mise trust mise.toml
mise install --include-task-tools
mise run setup
```

mise는 잠금 파일에 기록된 Node.js, pnpm, 안정 Rust와 Clippy, 포맷 검사 전용 nightly와 rustfmt를 설치한다. `mise run setup`은 `pnpm-lock.yaml`에 맞춰 의존성을 설치하고 Git 훅을 설정한다. 셸이 mise로 활성화되어 있지 않아도 아래 명령을 사용할 수 있다. Git 훅에서 호출할 수 있도록 Git을 실행하는 환경의 PATH에 mise를 둔다.

## 실행 및 검증

```sh
mise run dev
mise run validate
mise run build
```

프런트엔드와 Rust를 각각 검증하려면 `mise run validate:frontend`와 `mise run validate:rust`를 사용한다. 기존 pnpm이나 Cargo 명령을 직접 실행할 때는 `mise exec -- pnpm …` 또는 `mise exec -- cargo …`로 같은 도구 버전을 선택할 수 있다.

도구 버전을 변경할 때는 `mise.toml`을 수정한 뒤 `mise lock`으로 잠금 파일을 갱신한다. 프런트엔드와 Rust 라이브러리는 각각 `pnpm-lock.yaml`과 `src-tauri/Cargo.lock`으로 고정한다.

Windows 설치 파일 생성과 테스트는 Windows 11 x64에서 진행한다. [Windows 로컬 빌드](platforms/windows/build.md) 및 [Windows 미리보기 검증](platforms/windows/validation.md)을 따른다. 서명 키와 인증은 [macOS 배포](releases/macos.md) 및 [Windows 배포](releases/windows.md)에서 설정한다.
