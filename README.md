# MOMO 星球

一款移动端优先的像素风网页宠物养成游戏。采用原创像素角色与场景，实现多层观察、环境成长、日常照料、离线状态、触摸小游戏、商店、图鉴和代际基因继承。

## 本地运行

```bash
npm install
npm run dev
```

## 验证

```bash
npm run build
npm run test:e2e
```

游戏存档保存在浏览器 `localStorage` 中。状态引擎会结算最多 24 小时的离线变化，并在存储不可用或存档损坏时安全回退。
