# 寫作流程

- **Notes**：在 Obsidian 寫，Obsidian Git 推上 GitHub。
- **Blog**：在 Substack 寫，網站每天自動同步一次。
- **影評**：在 Letterboxd 寫，網站每 6 小時自動同步。

這個檔案只給自己看，不會出現在網站上。

## 內容放哪裡

| 種類 | 資料夾 | 網址 | 慣用標籤 |
|---|---|---|---|
| 專業筆記 | `_notes/` | `/notes/<檔名>/` | 自訂，例如 `computer-vision`、`paper` |
| Blog（月記、心得） | 在 Substack 寫，自動同步到 `_blog/substack/` | `/blog/<Substack 網址的 slug>/` | 無 |
| 影評 | 在 Letterboxd 寫，自動同步到 `_blog/letterboxd/` | `/blog/<片名>/` | `film`、`letterboxd` |

- 檔名就是網址，用英文小寫加 `-`，例如 `2026-11-monthly.md`、`perfect-days.md`。
- 每篇最上面都要有 front matter（範本在 `templates/`）：

```yaml
---
title: "文章標題"
date: 2026-11-29
tags: [film, japanese]
description: "列表上顯示的一句話摘要（可留空）"
---
```

- 不想公開的草稿：加上 `published: false`。
- 日期在未來的文章不會出現在網站上。
- 標籤會自動出現在 Notes／Blog 的篩選列和 `/tags/` 頁。首頁的 Recent updates 會自動抓最新的文章。

## Blog：Substack

1. 在 Substack 建好 publication 後，把網址填進 `_config.yml` 的 `substack_url`（例如 `"https://cjkang.substack.com"`）。
2. 之後在 Substack 發文就好。GitHub Action（`.github/workflows/substack.yml`）每天早上（台灣時間 9:37 左右）抓一次 RSS，把新文章轉成網站上的 Blog 文章。想馬上同步：GitHub → Actions → Update Substack posts → Run workflow。
3. 要改文章：在 Substack 改，下次同步會覆蓋網站上的版本。
4. 要從網站拿掉某篇：刪掉 `_blog/substack/` 裡對應的檔案（只在 Substack 刪不會影響網站）。
5. 付費限定的文章只會同步到公開的部分；Substack 的訂閱框、按鈕會自動拿掉。

## 第一次設定 Obsidian

1. Obsidian →「Open folder as vault」→ 選這個 repo 資料夾 `cjkang0601.github.io`。
2. Settings → Files & Links：
   - **Use [[Wikilinks]]：關掉**（GitHub Pages 不支援 `[[ ]]`、`![[ ]]`）。
   - New link format：Relative path to file。
   - Default location for new attachments：In the folder specified below → `assets/uploads`。
3. Settings → Core plugins → Templates：開啟，Template folder location 設成 `templates`。
4. Settings → Community plugins → 安裝 **Obsidian Git**：
   - 「Auto commit-and-sync interval」設成例如 10 分鐘；或手動用指令面板跑「Commit-and-sync」。
   - 第一次 push 需要 GitHub 帳號登入。macOS 通常會跳出鑰匙圈提示，或先在終端機 `git push` 一次讓它記住。
5. （建議）在 Obsidian 隱藏網站程式的資料夾：Settings → Files & Links → Excluded files，加入 `_blog`、`_layouts`、`_includes`、`_data`、`assets/css`、`assets/js`。

## 寫作小提醒

- 圖片：直接貼進 Obsidian，會存到 `assets/uploads/`，產生的 `![](../assets/uploads/xxx.png)` 連結在網站上也能用。
- 數學式（Notes 預設開啟）：`$...$` 是行內，`$$...$$` 是區塊。行內數學式裡如果有兩個以上的 `_`，可能被當成斜體，這時改用 `\_` 或區塊寫法。
- push 後約 1 分鐘網站會更新。可以在 GitHub repo 的 Actions 分頁看部署進度。

## 本機預覽（選用）

```sh
bundle exec jekyll serve --unpublished   # 需要先裝好 Ruby 3 + Jekyll
```

## 訪客地球（GoatCounter）

1. 到 https://www.goatcounter.com/signup 註冊。Code 自己取（例如 `cjkang`），網站就是 `cjkang.goatcounter.com`。
2. GoatCounter → Settings → 勾選「Allow adding visitor counts on your website」（總造訪次數才會即時更新）。
3. GoatCounter → 右上角帳號名稱 → API → 建立 token，權限勾「Read statistics」。
4. GitHub repo → Settings → Secrets and variables → Actions：
   - Secrets 新增 `GOATCOUNTER_TOKEN`，值填剛剛的 token。
   - （選用）Variables 新增 `GOATCOUNTER_START`，填開始統計的日期，例如 `2026-11-29`。
5. `_config.yml` 的 `goatcounter_code` 填上你的 code，push。
6. GitHub repo → Actions → 「Update visitor globe」→ Run workflow，先手動跑一次。之後每天台灣時間凌晨 2 點自動更新國家資料。
