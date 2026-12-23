# Noël 手势圣诞树

一棵可以直接打开的互动圣诞树礼物。页面里有分层树冠、环绕光带、雪村、可打开的礼盒、照片卡、可编辑信件，以及夜空烟花。支持摄像头手势，也支持触摸和鼠标。

公开版本不包含任何个人照片。打开后树上会显示金色占位相框，你可以换成自己的照片，再把整份礼物发给别人。

## 直接使用

1. 下载本仓库，或克隆到本地。
2. 用 Chrome 或 Edge 打开 `index.html`。
3. 允许摄像头权限后即可用手势操作；如果摄像头不可用，页面会自动改成触摸 / 鼠标模式。

也可以在仓库目录启动本地服务后再访问：

```bash
python -m http.server 8765
```

然后打开 `http://127.0.0.1:8765/index.html`。

手势识别需要联网加载 MediaPipe。没有网络时，场景本身仍可浏览，操作会回退到触摸和鼠标。

## 操作

| 操作 | 效果 |
| --- | --- |
| 握拳 | 碎片重新聚成圣诞树 |
| 张手并稍停 | 树冠散成漂浮碎片 |
| 手掌左右移动 | 旋转圣诞树 |
| 捏合 | 查看照片 |
| 拖拽 / 滚轮 | 旋转或拉近拉远视角 |
| 点击礼盒 | 打开礼物，查看玩偶、信件或贺卡 |
| 右上角照片按钮 | 添加、替换或删除照片 |
| 右上角信件按钮 | 阅读并修改圣诞信 |
| 右上角铃声按钮 | 播放或停止铃声 |

树长成之后，夜空会间歇出现普通烟花。大约每隔一分钟，会有四枚烟花同时升空，在星空中组成「圣诞快乐」。文字会停在绽放时的位置，不会跟着镜头转动。

## 做成自己的礼物

1. 打开页面后，点击右上角照片按钮，加入自己的照片。
2. 打开信件，改成你想送出的内容。
3. 如页面提供导出按钮，可导出一份带照片和信件的 HTML，直接发给对方。

请只使用你有权分享的照片。不要把含有他人肖像的礼物文件公开发布到网上，除非已经获得同意。

## 从源码重建

运行页面只需要 `index.html`。如果要改场景并重新打包：

```bash
cd _offline_build
npm install
python rebuild_index.py
```

`rebuild_index.py` 会打包 `_offline_build/app-entry.mjs`，并把圣诞树模型和礼盒素材写进新的 `index.html`。

主要源码：

- `_offline_build/app-entry.mjs`：场景、照片、手势和互动
- `_offline_build/village-scene.mjs`：雪村、雪人和礼盒
- `_offline_build/fireworks-show.mjs`：普通烟花和「圣诞快乐」烟花秀
- `_offline_build/keepsake-inspect.mjs`：打开礼盒后的 3D 查看
- `assets/christmas-tree.glb`：圣诞树模型
- `blender/`：圣诞树建模脚本和工程文件

## 第三方素材

- 玩偶、信封和贺卡模型来自 Mint.gg，许可证为 CC0 1.0。
- 礼盒模型来自 Kenney Holiday Kit，许可证为 CC0 1.0。
- 烟花轨迹参考了 MIT 许可的 [cmillsap/Fireworks](https://github.com/cmillsap/Fireworks)，并按本场景重写。
- 三维渲染使用 Three.js。

更完整的素材说明见 `assets/keepsakes/LICENSE.txt`。

## 许可证

本项目源代码以 [MIT License](LICENSE) 开源。第三方模型仍遵循其原许可证。

---

# Noël Gesture Christmas Tree

An interactive Christmas tree gift that runs in the browser. It includes a layered tree, orbiting light ribbons, a snow village, openable presents, photo cards, an editable letter, and night-sky fireworks. Camera gestures are optional; mouse and touch always work.

The public build ships without personal photos. Gold placeholder frames appear until you add your own pictures.

Open `index.html` in Chrome or Edge. Allow the camera if you want gesture control. Rebuild from source with `npm install` in `_offline_build`, then `python rebuild_index.py`.

Source code is MIT licensed. Bundled keepsake and gift models remain under their original CC0 licenses.
