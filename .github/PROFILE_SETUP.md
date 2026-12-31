# 個人 README 圖卡更新

個人頁使用 GitHub 帳號 `Chi-An-Chen`。Python 更新 `data/` 裡的兩份 JSON，Node.js 將資料畫成 `widgets/` 下的獨立 SVG，並更新 `README.md` 的替代文字和可展開的統計內容。

## 自動更新

將此目錄上傳至個人頁面 repository `Chi-An-Chen/Chi-An-Chen` 的 `main` 分支後，`.github/workflows/update-profile-art.yml` 會在每日 18:00 UTC（台灣次日凌晨 02:00）排程更新；也支援手動執行與 push 觸發。GitHub 的排程可能延遲，SVG 並非即時查詢。

語言圖卡使用可選的 Actions repository secret `LANGUAGES_TOKEN`：

- 有 key：讀取此帳號擁有、且 key 可存取的 public 與 private repositories。需授權所有要統計的 repositories；classic PAT 可使用 `repo`，fine-grained PAT 選取此帳號的所有 repositories 並允許 Metadata 讀取。
- 沒有 key／空值：只讀取 public repositories，Code 顯示 `Public only`，不推算 private 數量。
- key 無效或抓取失敗：停止更新並保留既有 SVG，不會靜默切換成不完整的統計。若 key 可見的 private 數量無法由 API 核對，應確認 key 的 repository 授權範圍。

用於提交圖卡的 `GITHUB_TOKEN` 由 Actions 自動提供；它不代替讀取其他 private repositories 的 `LANGUAGES_TOKEN`。Repository 的預設 Workflow permissions 可維持 Read；此 workflow 只在更新 job 明確要求 `contents: write`。若有組織政策或 branch protection 阻止提交，需依錯誤調整該限制。

## 首次設定：建議的最小權限

1. 前往 https://github.com/settings/personal-access-tokens/new 建立 Fine-grained PAT。
2. Token name：`profile-languages-readonly`；Expiration：90 days（到期前更新 repository secret）。
3. Resource owner：`Chi-An-Chen`；Repository access：`All repositories`，以涵蓋所有目前與未來擁有的 repos。只選取個人頁面 repo 無法統計其他 private repos。
4. Repository permissions：只保留 `Metadata: Read-only`；其餘 repository 與 account 權限不啟用。GitHub 的列舉 repositories／語言統計 API 只需要 Metadata 讀取，不需要 Contents 或 Workflows 寫入權限。請優先使用此 fine-grained token，而不是具備廣泛 `repo` 權限的 classic PAT。
5. Generate token 後，直接將值存入 https://github.com/Chi-An-Chen/Chi-An-Chen/settings/secrets/actions → New repository secret。Name 必須是 `LANGUAGES_TOKEN`；Secret 欄貼上 token。不放入 Variables、程式碼、README、commit、聊天或截圖。
6. 將檔案上傳至 repo 的 `main`，確保 `.github/workflows/update-profile-art.yml` 也有上傳。
7. https://github.com/Chi-An-Chen/Chi-An-Chen/actions → Update profile art → Run workflow → main → Run workflow。
8. 等執行成功後，確認 `data/profile-data.json` 的 `username` 為 `Chi-An-Chen`、`includes_private` 為 `true`，repo 數與自己的 repo 清單一致。公開輸出只保存聚合數字；private 數量及語言加總會公開，不包含 private repo 名稱或程式碼。

## 目前 workflow 的保護

- 只在本人的 `main` 執行；沒有 `pull_request`／`pull_request_target` 觸發。
- checkout、setup-python 和 astral-sh/setup-uv 固定完整 commit SHA。更新檔案時直接使用 Git。
- `LANGUAGES_TOKEN` 只在語言統計步驟作為環境變數傳入；腳本只將它放在送往 GitHub API 的 Authorization header，不輸出或保存它。
- 提交前執行驗證：確認帳號、統計、SVG 與聚合 JSON 欄位，並檢查常見 GitHub token 格式；若發現疑似 key，僅回報檔名，不將 key 印進公開 log。只加入指定的 README、兩份 JSON、12 份 widget SVG 和四份舊版 SVG。
- `.gitignore` 排除常見本機 secret 與快取檔。這不是完整的 secret scanner；上傳前仍需確認 staged files，避免將 key 寫進允許上傳的檔案。
- 不能保證任何 workflow 永遠不洩漏。能修改此 repo workflow 的人也可能利用 secret，因此只給可信任的人 write access；若 token 曾出現在公開內容，立即 revoke 並建立新 token。

排程每天約台灣凌晨 02:00 執行；GitHub Actions 高負載時可能延遲或漏跑，並不保證準點。Public repo 若 60 天沒有活動，GitHub 可能停用 schedule。此流程正常會定期提交時間戳，若停止更新仍需檢查 Actions 狀態。README 圖片可能有快取，先以 workflow 執行結果與 `generated_at` 判斷資料是否更新。

常見錯誤：HTTP 401 通常是 key 無效或到期；HTTP 403 需檢查權限與 API rate limit；private 數量不足時檢查是否選了 All repositories；提交被拒絕時檢查 `contents: write` 或分支保護。Key 到期時 workflow 會失敗並保留上一版圖卡，只有 secret 未設定或空值時才改成 public-only。

## 本機產圖與檢查

從 repo 根目錄執行以下指令即可使用現有快照，不需要網路、金鑰或 npm 套件。請使用 Node.js 20 以上與 Python 3.11 以上。

```sh
node scripts/render_widgets.mjs
node --test scripts/widget*.test.mjs
python3 scripts/check_profile.py
```

`node scripts/render_widgets.mjs --check` 只檢查 README 與已產生的 SVG 是否符合目前資料。若要改個人介紹，請寫在 `<!-- profile-widgets:start -->` 和 `<!-- profile-widgets:end -->` 範圍外。範圍內的內容由產生器管理。兩個註解都需保留。

## 切換圖卡配色

在 `scripts/widget_theme.mjs` 最後一行設定 `profileTheme`，再執行上面的本機產圖與檢查指令。每款都包含深、淺兩套顏色。主圖、靜態版、週比較與月統計會一起換色，之後的每日更新也沿用這個選擇。

| 配色 | 設定值 | 波形與標記 |
| --- | --- | --- |
| 墨朱 | `themes.sumi` | 銀灰或墨灰山稜，朱紅標示單日高峰所在週 |
| 月藍 | `themes.ai` | 霧藍或鈷藍波紋，保留較明顯的玻璃反光 |
| 砂庭 | `themes.suna` | 砂金或茶褐細線，同心圓標示兩種高峰 |

所有配色使用相同的每週總數與前緣曲線。玻璃效果由 SVG 漸層、半透明邊緣與柔和陰影繪製，無須載入外部素材。修改配色時請一併提交產生的 12 張 SVG。

## 更新資料

需要新數據時，先在本機 Python 環境安裝依賴並重跑資料和舊圖卡的更新流程。執行最後一個 Python 產圖指令前，先確認環境中的 `GH_TOKEN` 已符合上述統計範圍。未設定時會以公開資料覆寫現有語言快照。

```sh
python3 -m pip install -r scripts/requirements.txt
python3 scripts/fetch_contributions.py
python3 scripts/generate_streak_svg.py
python3 scripts/render_stats_svg.py
python3 scripts/render_profile_svg.py --snapshot data/profile-data.json
node scripts/render_widgets.mjs
node --test scripts/widget*.test.mjs
python3 scripts/check_profile.py
```

## 個人頁的呈現

- `scripts/widget_data.mjs` 按週日到週六彙總貢獻。首尾不滿一週時只計入快照範圍。波形前緣代表每週總數，後方細線是裝飾。標記最多貢獻的一週和最高單日所在週，兩者重疊時只畫一個標記，並列採最早日期。
- `scripts/widget_svg.mjs` 繪製週貢獻、Skills 與 Code。可在 `skills()` 修改 LLMs、VLMs、Computer vision 和 Edge & backend 的說明。`scripts/widget_motion.css` 控制一次性的進場與四個技能圖示動畫。SVG 內的 CSS 隨配色切換，沒有外部字型、圖片或 JavaScript。
- `scripts/render_widgets.mjs` 組合 README 主圖和作品連結。四種寬度各有動畫與靜態版，依視窗寬度及減少動態效果的偏好由 `<picture>` 選用。GitHub 在 768 px 開始顯示左側欄，因此 768–919 px 的視窗會再切回單欄。
- `scripts/widget_details.mjs` 產生兩組 GitHub 原生 `<details>` 和桌面、手機各一份的週比較及月統計圖。週比較使用相同的長條比例尺。
- 保留原來的 `contrib-heatmap.svg`、`contrib-heatmap-mobile.svg`、`stats.svg` 和 `avi-ascii.svg` 供舊連結使用。README 只載入 `widgets/` 的圖片。

## 資料意義

- 語言圖卡不顯示 `TeX`，也不將其併入 `Other`；語言數量與百分比以排除 TeX 後的語言重新計算。論文 repo 仍保留於 repository 數量及其他統計，`data/profile-data.json` 的原始聚合數字也保留 TeX。
- Code 以此帳號擁有的 repositories 為準，包括 forks 與 archived。語言比例按各 repo 預設分支的 GitHub language bytes 加總，不代表你親自撰寫的程式碼或熟練度。`data/profile-data.json` 只保存聚合數字，不含 private repository 名稱。舊版經驗圖卡的文字保留在 `scripts/render_profile_svg.py` 的 `EXPERIENCES`。
- 週貢獻、展開的週比較與月統計、舊版貢獻圖和統計圖共用 `data/contributions.json`，從你的公開 GitHub contribution calendar 重新擷取。private contribution 數量是否包含在內，依個人頁面的「Private contributions」可見性設定；此處不使用語言統計的 key。
- 資料帳號與預期帳號不一致時，renderer 直接失敗；不再退回原作者的舊 snapshot。原本的照片與 ASCII 工具留作歷史素材，更新流程不會呼叫它們。

參考：[GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)、[Repository languages API](https://docs.github.com/en/rest/repos/repos#list-repository-languages)、[Contribution visibility](https://docs.github.com/en/account-and-profile/how-tos/contribution-settings)。
