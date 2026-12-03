# BA-Favorites 数据分支

> [回到 master 分支](../../tree/master/)

> [!NOTE]
> 本分支由 GitHub Actions 手动触发生成，请勿直接修改。

## 目录结构

```
public/data/         已发布的数据产物（与 master 的路径镜像，构建时直接 checkout 落位）
  students.json        角色数据，由 scripts/build-data.mjs 合并上游基底与本地 curation 生成
  schools.json         学校数据，来自上游快照
LICENSE-DATA         数据许可协议
README.md            本文件
```

## 更新机制

- 在 GitHub Actions 页面手动运行「更新数据」工作流（`workflow_dispatch`）。
- 构建输入始终来自上游，不从本分支回填，被上游删除的数据不会复现。
- 仅当 `students.json` / `schools.json`（或 `docs/` 内的说明文件）发生变化时才会提交，提交从上次快照延续。

## 许可协议

- **数据**：源自 [基沃托斯古书馆（kivo.wiki）](https://kivo.wiki) 的内容遵循 [CC BY-SA 4.0](LICENSE-DATA) 协议，再分发须署名并以相同方式共享，详见 [LICENSE-DATA](LICENSE-DATA)。
- **代码**：采用 [MIT](../../blob/master/LICENSE) 协议，详见 master 分支。
