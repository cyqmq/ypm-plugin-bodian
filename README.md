# 波点音乐 · YesPlayMusic 插件

把 [波点音乐](https://bodian.com/)（Bodian Music，底层为酷我/酷我系音源，`bd-api.kuwo.cn`）接进
[YesPlayMusic](https://github.com/qier222/YesPlayMusic)：

搜索、首页推荐、排行榜、歌单广场（含分类）、话题、音乐日历、最近播放、听歌统计、我的歌单 / 收藏、
我喜欢的音乐、评论、歌词，以及按音质取流播放。扫码登录；登录态和本机 `devid` 都存在插件自己的存储里。

插件协议遵循 [YesPlayMusic 插件开发指南](https://github.com/qier222/YesPlayMusic/blob/main/docs/plugins.zh-CN.md)，
在应用内置的 QuickJS-ng 引擎里运行（无 Node、无 DOM，只用 `fetch` 和 `host` API）。

> 需要 **YesPlayMusic 3.1.0** 或更新版本。插件声明了 `minAppVersion: 3.1.0`，
> 因为用到了 3.1.0 才有的 `testConnection` 和 `host.cache.invalidate`。

## 安装

插件是一个文件夹，`plugin.json` 在顶层。任选一种：

- 从 GitHub 安装：设置 → 插件 →「安装插件」，粘贴 `github.com/cyqmq/ypm-plugin-bodian`（或 `https://github.com/cyqmq/ypm-plugin-bodian`）。
- 从本地文件夹安装：设置 → 插件 →「安装插件」→「从本地文件夹安装…」，选中本目录。
- 或者把本目录复制到 YesPlayMusic 的插件目录：
  - Windows：`%APPDATA%\YesPlayMusic\plugins\<id>\`
  - macOS：`~/Library/Application Support/YesPlayMusic/plugins/<id>/`
  - Linux：`$XDG_DATA_HOME/YesPlayMusic/plugins/<id>/`（默认 `~/.local/share/...`）

装好后在设置 → 插件 →「音乐来源」里选中「波点音乐」，就能在搜索页搜索并播放。
开发时改动代码后，在 设置 → 插件 里点「重新加载」。

### 发布新版本

改 `plugin.json` 的 `version`，再发一个 tag 和它一致的 GitHub Release（`v0.1.1` 或 `0.1.1` 都行）。
应用会在插件卡片和设置里提示更新（也可以打开「自动更新」）。

## 登录

侧栏左下角账号处点登录，用波点音乐 App 扫码并在手机上确认。登录不是必须的：
搜索、歌单、免费歌曲都能直接播；VIP 歌曲需要登录且有对应权限。

> 波点的 token 绑定本机 `devid`，插件把 `devid` 持久化在自己的存储里。清掉插件数据后需要重新登录。

## 设置

| 设置 | 说明 |
| --- | --- |
| 音质覆盖 | `跟随播放器` / `标准（128k MP3）` / `高（有 FLAC 给 FLAC，否则 320k MP3）` / `无损（FLAC）` |

## 能做什么

| 功能 | 说明 |
| --- | --- |
| 搜索 | 单曲 / 歌手 / 专辑 / 歌单；输入框为空时给出热搜词，输入时给出联想 |
| 首页 | 每日推荐、猜你想听（电台）、场景电台（开车/运动/学习/睡前…）、波点实验室、听点不一样的、主题歌单、心动收藏相似推荐、推荐歌单、排行榜 |
| 发现页 | 顶部 tab：排行榜 / 歌单广场 / 话题 / 音乐日历 / 最近播放 / 听歌统计 |
| 排行榜 | 卡片带前 5 首；点开看完整榜单 |
| 歌单广场 | 按页浏览，能一直翻下去；也能按分类（主题/流派/语言/心情/场景/年代）找 |
| 话题 | 波点听众的话题，点开就是一个歌单 |
| 音乐日历 | 每天一条音乐故事，卡片上带歌名和歌手，点开是一张以那首歌开头的小歌单 |
| 我的歌单 | 新建、重命名、删除、加歌、移出歌曲 |
| 收藏 | 收藏/取消收藏别人的歌单、专辑，关注/取关歌手 |
| 我喜欢的音乐 | 喜欢/取消喜欢 |
| 评论 | 读热门 / 最新评论、发布评论、给评论点赞 |
| 歌词 | LRC |
| 播放 | 按音质取流：标准=128k MP3；高=波点的 hires 档（有 FLAC 给 FLAC，没有给 320k MP3）；无损=FLAC |
| 歌曲右键菜单 | 「在波点音乐网页中打开」 |

## 已知限制

- 波点对有 FLAC 的歌只提供 128k 的 MP3；「高」音质先要 hires 档：有 FLAC 给 FLAC，没有则给 320k MP3，若连 320k 也没有才退到 128k（按波点实际返回）。
- 单张歌单最多读取 1000 首；收藏的歌单最多列出 1000 张。
- 电台-睡前，前 4 次连续请求返回全相同的歌曲（波点服务端行为，插件无法改变）。
- 歌手页歌曲只取前 100 首（`index.js` 顶部的 `ARTIST_TRACK_LIMIT`，需要更多可以调大）。
- 收藏的专辑（`savedAlbums`）走 `service/collect/6/list`，字段名可能与实际返回不同，需要登录后实机核对。
- 评论的「最新」排序（`comments/v3/list`）可能不被波点支持，失败时会自动回退到热门。
- 音频本身在播放器侧请求，网络权限只声明了 API 与歌词两个主机；封面、音频地址等由应用直接加载。

## 来源与致谢

- 插件协议：[YesPlayMusic 插件开发指南](https://github.com/qier222/YesPlayMusic/blob/main/docs/plugins.zh-CN.md)。
- 波点音乐的接口与取流/音质阶梯，参考社区已有的波点接口实现与 MyGo Music 的波点插件思路整理，未使用任何第三方付费接口。
- 图标使用波点音乐官方 logo（取自 `bodian-oia.kuwo.cn` 的站点素材，裁成正方形）。波点音乐及其标识归版权方所有，本插件仅用于在 YesPlayMusic 中读取并播放其公开接口数据，不存储、不转发其音频，也不主张任何权利。

## 开发与测试

不需要真机：`tests/` 里的测试用 Node 26 的 `node:test` 跑，用一个模拟的 `host` 和真实的网络调用验证插件
的导出面、字段映射和各页面的取数（未登录的部分）：

```
node --check index.js
node --test tests/smoke.test.mjs
node --test tests/pages.test.mjs
```

登录、收藏、建歌单等写操作需要真实的账号，请实机验证。
