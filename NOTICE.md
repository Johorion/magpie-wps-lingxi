# NOTICE

本仓库是 WPS 灵犀 magpie 供应商插件的 **Johorion 维护副本**，以 MIT 许可分发。

代码脉络（均来自公开的 MIT 许可包）：

- 上游实现：`@kevinfx/magpie-wps-lingxi`（npm，0.3.9），其 0.3.0 起的桌面端
  agent-runtime 基线取自 `baijiu666/magpie-wps-lingxi` 0.4.11。
- 上游合入的社区贡献：shadyrispy（agent-runtime 平面 + Cookie 归一化）、
  kvoon3（`variants` 形状）、411304344（粘贴 Cookie 登录）、MYCF711、
  baijiu666（任务中心一次性任务）。

本副本的改动：包名与仓库指向改为 `@johorion/magpie-wps-lingxi` /
`Johorion/magpie-wps-lingxi`，安装说明与入口声明同步更新；
上游接口实现、模型目录与额度逻辑保持原样。

WPS 灵犀、金山文档等名称与图标归其权利人所有，本仓库不表示任何官方关联。
