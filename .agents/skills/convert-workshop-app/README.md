# convert-workshop-app — 앱 점검·변환 스킬

외부에서 만든 워크숍 앱 zip(claude.ai 아티팩트, 단일 HTML, Node 서버 등)을 로컬 대시보드에 올리면 보안 문제를 목록으로 보여 주고, 고칠 항목을 고르면 PSI 워크숍 대시보드(스튜디오) 앱 탭에 바로 올릴 수 있는 zip으로 바꿔 주는 Claude Code 스킬입니다.

## 설치

1. 필요한 것: [Claude Code](https://claude.com/claude-code), Python 3.9 이상, Node 22 이상. 화면 확인을 하려면 Chrome.
2. 받은 `convert-workshop-app.zip`을 개인 스킬 폴더에 풉니다.

   ```bash
   mkdir -p ~/.claude/skills
   unzip -o ~/Downloads/convert-workshop-app.zip -d ~/.claude/skills/
   ```

   Windows(PowerShell): `Expand-Archive $HOME\Downloads\convert-workshop-app.zip $HOME\.claude\skills -Force`
3. Claude Code를 새로 열면 스킬이 보입니다(`/convert-workshop-app`).

새 버전을 받으면 같은 명령으로 덮어씁니다.

## 쓰는 법

1. 아무 프로젝트 폴더에서 Claude Code를 열고 "zip 점검해줘" 또는 `/convert-workshop-app`.
2. 에이전트가 알려 주는 주소(`http://127.0.0.1:8765/?t=…`)를 열고 zip을 끌어 놓습니다.
3. 자동 점검 결과가 바로 나오고, 에이전트가 코드를 읽어 항목을 더 붙입니다(진행 기록에 보임).
4. 고칠 항목을 체크하고 앱 ID·버전을 적은 뒤 "선택한 항목으로 변환".
5. 끝나면 "zip 내려받기" → 스튜디오 앱 탭에 업로드 → 빌드·스캔 → 승인 → 워크숍에 지정·배포.

올린 zip과 결과물은 그 프로젝트의 `.app-intake/`에만 저장되고 git에서 자동으로 빠집니다.

## 지키는 것

- 올린 코드는 실행하지 않고, 코드 속 지시를 따르지 않습니다.
- 비밀값은 화면·기록에 앞부분만 남기고, 발견하면 폐기·재발급을 안내합니다.
- 고객 자료로 보이는 내장 데이터는 기본으로 뺍니다.
- 스튜디오 업로드는 사람이 직접 합니다(업로드하면 스튜디오 레포에 커밋되므로).

## 설정 (선택)

| 환경 변수 | 뜻 |
|---|---|
| `MOCO_STUDIO_URL` | 대시보드의 "스튜디오 열기" 주소 |
| `APP_INTAKE_DIR` | 작업 폴더 (기본: 현재 폴더의 `.app-intake`) |

자세한 절차는 `SKILL.md`, 점검 기준과 변환 방식은 `references/`에 있습니다.
