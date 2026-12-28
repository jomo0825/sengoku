# 天下之卷

**[點這裡開始玩](https://jomo0825.github.io/sengoku/)**

自製的戰國策略遊戲，直接在瀏覽器裡玩。手機和電腦都能玩，免安裝。

![標題畫面](images/title.jpg)

![地圖](images/game.jpg)

![合戰](images/battle.jpg)

![手機橫拿的樣子](images/phone.jpg)

## 四個版本，隨時切換

| 版本 | 特色 |
| --- | --- |
| **高解析版**（預設） | 重新繪製的地圖、大名立繪與電影式開場，觸控和滑鼠直接點 |
| SNES 版 | 超級任天堂規格的點陣圖版，22 種結局 |
| 早期 SNES 版 | 第一個 SNES 版 |
| NES 版 | 紅白機規格，最早的版本 |

高解析版在標題或選大名畫面按「其他版本」切換；其他三版按右上角「選單」。各版本的進度分開保存。選單裡也可以打開你自己合法持有的 `.nes`、`.sfc`、`.smc`、`.zip` 檔。

![SNES 版的開場](images/opening.gif)

## 怎麼玩

選一位大名，經營領地、徵兵出征，統一十六國。每一季讓自己的每一國行動一次，再按「結束本季」。合戰時出牌較量：突擊剋奇襲、奇襲剋堅守、堅守剋突擊。

高解析版第一次會載入約 10 MB 的圖片，音樂邊玩邊載。手機橫拿畫面最大，可以按「全螢幕」；iPhone 請用 Safari 的「加入主畫面」。

SNES 與 NES 版的電腦鍵盤：W A S D 移動，← 是 A（確定），↓ 是 B（取消），空白鍵是 Select，Enter 是 Start；按鍵可以在選單裡更改。也支援手把。

遊戲和進度只存在你自己的裝置上，不會上傳。

## 作者

傅子恒，中原大學資訊管理學系副教授。歡迎來信聊遊戲、教學或合作：[jomo0825@gmail.com](mailto:jomo0825@gmail.com)

## 授權與出處

- 本專案自製的部分（遊戲、圖像、劇情、SNES 與 NES 版音樂、網頁介面）© 2026 傅子恒，採用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hant)：可以分享和修改，但要註明出處，且不得用於商業用途。全文見 [LICENSE](LICENSE)。
- 下列第三方元件不在此授權範圍內，各依自己的授權。
- **整包一起使用時僅限非商業用途。** SNES 模擬核心是 [Snes9x](https://github.com/snes9xgit/snes9x)（© Snes9x 開發團隊），其授權不允許商業使用，全文見 [licenses/snes9x.txt](licenses/snes9x.txt)。WebAssembly 版本來自 [@wasm-gaming/snes9x-wasm](https://www.npmjs.com/package/@wasm-gaming/snes9x-wasm)（包裝程式為 MIT 授權）。
- 遊戲文字的點陣字：[GNU Unifont](https://unifoundry.com/unifont/)，見 [licenses/gnu-unifont.txt](licenses/gnu-unifont.txt)。
- 標題與其他大字：[Yuji Boku](https://github.com/Kinutafontfactory/Yuji)（SIL OFL 1.1）與文鼎 PL 中楷（Arphic Public License），見 [licenses](licenses)。
- 介面字型由 Google Fonts 載入：DotGothic16、Noto Sans TC。
- 高解析版與 SNES 版的人物、場景圖以 GPT Image 生成，再加工成遊戲素材。
- 高解析版立繪與旗幟上的家紋參考或取自 Wikimedia Commons 的圖樣（經重繪、縮放、加粗）：織田木瓜、上杉笹、丸の内に二つ引、三つ盛木瓜、三階菱に五つ釘抜、二頭立波（Mukai）、三つ盛亀甲に花菱（Wikiwikiyarou，改自 Mukai），皆為 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.zh-hant)；八藤參考発光大王堂的圖樣。
- 高解析版的六首背景音樂以 [Suno](https://suno.com) 生成後剪接，**不包含在上面的 CC 授權裡**，僅供本遊戲非商業使用，請勿另外取用。
- 高解析版的音效取自 OpenGameArt、Freesound 等處，出處與各自的授權見 [hd/sound-credits.txt](hd/sound-credits.txt)。
- 高解析版的繪圖引擎：[PixiJS](https://pixijs.com)（MIT），見 [hd/pixi-license.txt](hd/pixi-license.txt)。

這是個人自製作品，與任天堂及任何歷史遊戲的發行公司都沒有關係。
