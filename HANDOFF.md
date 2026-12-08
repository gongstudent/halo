# 个人博客脚手架（基于 Halo 裁剪）项目交接文档

## 1. 项目定位与核心能力

本项目基于 `gongstudent/halo`（Halo `2.28.0-SNAPSHOT`）裁剪而来，目标作为**单作者个人博客脚手架**：

- **前台展示完全开放**：保留 Halo 原生主题引擎（Thymeleaf 服务端渲染）及公开内容接口（`/`, `/archives`, `/categories`, `/tags`, `/posts/*`, `/pages/*`, `/apis/api.content.halo.run/**`），访客无需任何登录即可完整浏览，且彻底移除前台注册、找回密码、第三方登录与 `/uc` 个人中心入口。
- **后台管理平台鉴权保护**：保留 `/console`（Vue 3 + TypeScript）后台管理平台与管理 API 鉴权（`/console/**`, `/api/**`, `/apis/**`, `/actuator/**`），登录后统一跳转至 `/console`，并提供单管理员个人资料页（`/console/profile`）用于维护头像、昵称、邮箱与修改密码。
- **插件体系完整保留**：`api/` 扩展契约、`platform/plugin/`、`SharedApplicationContextFactory`、`PluginReconciler`、`UiPluginEndpoint`、`SecurityWebFiltersConfigurer` 及前端 `ui/console-src/modules/system/plugins/` 与 `ui/src/vite/library-external.ts` 均完整保留，可正常安装、启用和管理 Halo 插件。
- **核心博客功能保留**：文章（Posts）、独立页面（Pages）、附件媒体库（Attachments）、评论（Comments）、菜单（Menus）、主题（Themes）、概览仪表盘（Dashboard）、基础设置（Settings）、备份与工具（Backup/Tools）。

---

## 2. 关于「能否用 1Panel 替换后台管理平台」的评估与 Ubuntu 部署方案

### 2.1 结论：不能直接替换，但在 Ubuntu 上互补配合

- **定位不同，无法替代博客 CMS 后台**：
  - **[1Panel](https://github.com/1Panel-dev/1Panel)** 是 **Linux 服务器运维管理面板**（面向 Ubuntu/Debian/CentOS 基础设施），核心能力是管理 Docker / Docker Compose 容器、OpenResty/Nginx 反向代理、自动 SSL/HTTPS 证书、系统监控、数据库、防火墙与轻量 AI 运行环境（如 Ollama 等）。**它不提供文章编辑、分类标签、评论管理、主题切换或 Halo 插件管理功能**。
  - **Halo Console（`/console`）** 是**博客内容与业务后台**，负责文章写作与发布、页面/菜单/附件/评论管理、博客主题与插件管理。
- **Ubuntu 推荐架构（上下层分工）**：
  - **基础设施运维层（Ubuntu + 1Panel）**：在 Ubuntu 服务器安装 1Panel，用于运行与监控本博客项目的 Docker 容器、配置域名反向代理、签发续期 HTTPS 证书、管理数据目录备份。
  - **应用业务层（本项目裁剪版 Halo）**：容器对外暴露 `8090` 端口（由 1Panel OpenResty 反代），对访客开放公开博客前台，对管理员提供鉴权保护的 `/console` 后台。

### 2.2 Ubuntu + 1Panel 推荐部署方式

1. **在构建机或 Ubuntu 上打包镜像**（使用仓库根目录现有 [Dockerfile](Dockerfile)）：

   ```bash
   # 1. 构建前端资源到 ui/build/dist/ui
   pnpm -C ui install --frozen-lockfile
   pnpm -C ui build

   # 2. 使用 JDK 21 容器打包 Spring Boot Fat JAR（产出至 application/build/libs/*.jar）
   docker run --rm \
     -v "$PWD":/workspace \
     -v halo-gradle-cache:/root/.gradle \
     -w /workspace \
     eclipse-temurin:21-jdk \
     ./gradlew :application:bootJar -x :ui:doBuild

   # 3. 构建可部署 Docker 镜像
   docker build -t personal-blog:latest .
   ```
2. **在 1Panel 中通过 Docker Compose 编排启动**：

   ```yaml
   services:
     personal-blog:
       image: personal-blog:latest
       container_name: personal-blog
       restart: unless-stopped
       ports:
         - "127.0.0.1:8090:8090"
       volumes:
         - /opt/personal-blog/data:/root/.halo2
       environment:
         - JVM_OPTS=-Xms256m -Xmx512m
         - TZ=Asia/Shanghai
   ```
3. **在 1Panel「网站」中配置反向代理与 HTTPS**：
   - 新建反向代理站点，绑定个人域名，代理目标指向 `http://127.0.0.1:8090`；
   - 在 1Panel 面板申请 Let's Encrypt SSL 证书并开启强制 HTTPS；
   - 定期备份宿主机 `/opt/personal-blog/data`（内含 H2 数据库、上传附件、主题与插件目录；如使用外置 PostgreSQL/MySQL，可在 1Panel 中另起数据库容器并通过 `SPRING_R2DBC_URL` 等参数接入）。

---

## 3. 项目整体改动清单

### 3.1 后端改动（`application/`）

本次仅裁剪 `application/` 内业务与预认证入口，**未修改 `api/` 与 `platform/`**，保证插件二方接口与扩展点契约完全兼容。

1. **移除 `/uc` 页面服务并统一将登录/跳转收敛至 `/console`**：
   - [WebFluxConfig.java](application/src/main/java/run/halo/app/infra/config/WebFluxConfig.java)：将 `/uc` 及 `/uc/**` 的 HTML GET 请求改为 `302` 重定向至 `/console`，不再加载 `uc.html`。
   - [LoginSuccessHandler.java](application/src/main/java/run/halo/app/security/authentication/LoginSuccessHandler.java)、[ExceptionSecurityConfigurer.java](application/src/main/java/run/halo/app/security/ExceptionSecurityConfigurer.java)、[ProfileCompletionFlow.java](application/src/main/java/run/halo/app/security/profile/ProfileCompletionFlow.java)：登录成功及已登录访问 `/login` 的默认跳转目标由 `/uc` 改为 `/console`。
   - [system-default-role.yaml](application/src/main/resources/extensions/system-default-role.yaml)、[role-template-uc-content.yaml](application/src/main/resources/extensions/role-template-uc-content.yaml)：角色注解 `rbac.authorization.halo.run/redirect-on-login` 调整为 `/console`。
   - [InitializeRedirectionWebFilter.java](application/src/main/java/run/halo/app/security/InitializeRedirectionWebFilter.java)：初始化重定向拦截路径移除 `/signup`。
2. **移除多用户注册、找回密码、第三方登录、邮箱验证码登录、切换用户、2FA 与设备追踪**：
   - **安全与权限规则**：[AuthorizationExchangeConfigurers.java](application/src/main/java/run/halo/app/security/authorization/AuthorizationExchangeConfigurers.java) 移除 `/signup`、`/login/impersonate`、`/logout/impersonate`、`/challenges/**`、`/password-reset/**`、`/complete-profile/**`、`/uc/**` 规则；保留 `/console/**` 鉴权、`/api/**` + `/apis/**` + `/actuator/**` 的 `RequestInfoAuthorizationManager` RBAC 鉴权、`/login` + `/logout`，以及公开前台 `/**` 开放访问。
   - **彻底关闭开放注册**：[GlobalInfoServiceImpl.java](application/src/main/java/run/halo/app/infra/actuator/GlobalInfoServiceImpl.java) 与 [SiteSettingVo.java](application/src/main/java/run/halo/app/theme/finders/vo/SiteSettingVo.java) 固定返回 `allowRegistration = false`、`mustVerifyEmailOnRegistration = false`，防止主题或前端展示注册入口。
   - **移除预认证与多账号安全类**：
     - 注册与资料补全：`PreAuthSignUpEndpoint`、`AgreementPageFetcher`、`PreAuthOAuth2RegistrationEndpoint`、`EmailProfileCompletionEndpoint`、`ProfileCompletionFilter`、`ProfileCompletionSecurityConfigurer`、`EmailProfileCompletionRequirement`。
     - 密码找回：`EmailPasswordRecoveryService` / `EmailPasswordRecoveryServiceImpl`、`ResetToken*`、`PreAuthEmailPasswordResetEndpoint`、`*PasswordResetAvailabilityProvider*`。
     - 邮箱验证码登录：`EmailCodeSecurityConfigurer`、`PreAuthEmailCodeLoginEndpoint`、`EmailCodeService` 及相关 token/converter/manager、预设 `authprovider-email-code.yaml`。
     - OAuth2 绑定与注册：`OAuth2SecurityConfigurer`、`MapOAuth2AuthenticationFilter`、`OAuth2RegistrationService`、`DefaultOAuth2LoginHandlerEnhancer` 等，并简化 [PreAuthLoginEndpoint.java](application/src/main/java/run/halo/app/security/preauth/PreAuthLoginEndpoint.java)。
     - 切换用户：`SwitchUserConfigurer`（`/login/impersonate`、`/logout/impersonate`）。
     - 两步验证（2FA/TOTP）：删除 `TwoFactorAuthSecurityConfigurer`、`PreAuthTwoFactorEndpoint`、`TwoFactorAuthEndpoint`、`Totp*` 及 `TwoFactorAuthenticationMixin`（同步清理 [HaloSecurityJackson2Module.java](application/src/main/java/run/halo/app/security/jackson2/HaloSecurityJackson2Module.java)、[LoginSecurityConfigurer.java](application/src/main/java/run/halo/app/security/authentication/login/LoginSecurityConfigurer.java)），并在 [application.yaml](application/src/main/resources/application.yaml) 中设置 `halo.security.two-factor-auth.disabled: true` 与 `halo.security.password-reset-methods: []`。
     - 设备追踪与无侵入兼容桩：删除 `DeviceEndpoint`、`DeviceReconciler`、`DeviceSecurityConfigurer`、`DeviceSessionFilter`、`NewDeviceLogin*`、`DeviceServiceImpl` 等，新增无操作占位 Bean [NoopDeviceService.java](application/src/main/java/run/halo/app/security/device/NoopDeviceService.java) 以满足 `UserServiceImpl`、`UserReconciler` 等现有 DI 注入，并简化 [LoginHandlerEnhancerImpl.java](application/src/main/java/run/halo/app/security/LoginHandlerEnhancerImpl.java) 与 [PersistentTokenBasedRememberMeServices.java](application/src/main/java/run/halo/app/security/authentication/rememberme/PersistentTokenBasedRememberMeServices.java)。
   - **登录页模板清理**：更新 [login.html](application/src/main/resources/templates/login.html)、[login_local.html](application/src/main/resources/templates/login_local.html)、[gateway_fragments/common.html](application/src/main/resources/templates/gateway_fragments/common.html)、[gateway_fragments/login.html](application/src/main/resources/templates/gateway_fragments/login.html) 及对应 i18n `.properties` / `static/js/main.js`，移除注册/找回密码/第三方登录/切换用户/2FA/邮箱验证码模板与静态图标资源。
3. **通知模块裁剪（插件兼容模式）**：
   - 保留 `NotificationCenter` 与 `NotificationReasonEmitter` 核心 Bean（`SharedApplicationContextFactory` 会将其暴露给插件，且评论等内部事件会调用）。
   - 删除 `/uc` 侧通知 HTTP 端点：`UserNotificationEndpoint`、`UserNotificationPreferencesEndpoint`、`UserNotifierEndpoint`，并微调 [EmailNotifier.java](application/src/main/java/run/halo/app/notification/EmailNotifier.java)。
   - 保留 Console 依赖的 `UcUserEndpoint`（当前登录用户详情/权限/头像）、`UcUserPreferenceEndpoint`（仪表盘布局偏好）与 `AnnotationSettingEndpoint`。
4. **后端测试同步更新**：
   - 删除已移除功能的对应测试类，并更新 [WebFluxConfigTest.java](application/src/test/java/run/halo/app/config/WebFluxConfigTest.java)、[InitializeRedirectionWebFilterTest.java](application/src/test/java/run/halo/app/security/InitializeRedirectionWebFilterTest.java)、[HaloSecurityJacksonModuleTest.java](application/src/test/java/run/halo/app/security/jackson2/HaloSecurityJacksonModuleTest.java)、[PreAuthLoginEndpointTest.java](application/src/test/java/run/halo/app/security/preauth/PreAuthLoginEndpointTest.java)、[PersistentTokenBasedRememberMeServicesTest.java](application/src/test/java/run/halo/app/security/authentication/rememberme/PersistentTokenBasedRememberMeServicesTest.java)、[UserFacingExceptionI18nTest.java](application/src/test/java/run/halo/app/infra/exception/handlers/UserFacingExceptionI18nTest.java) 以匹配裁剪后的行为。

### 3.2 前端改动（`ui/`）

1. **移除 `/uc` 独立应用入口**：
   - 删除 `ui/uc.html` 与整个 `ui/uc-src/` 目录。
   - 更新 [ui/vite.config.ts](ui/vite.config.ts)（移除 `@uc` 别名与 `uc` 构建入口，完整保留 `ui/src/vite/library-external.ts` 插件外部共享运行时）、[ui/tsconfig.app.json](ui/tsconfig.app.json)、[ui/x18n.config.yml](ui/x18n.config.yml)、[ui/build.gradle](ui/build.gradle)、[ui/packages/design-tokens/src/check-sync.mjs](ui/packages/design-tokens/src/check-sync.mjs) 及 [ui/AGENTS.md](ui/AGENTS.md)。
   - 将原 `uc-src` 中被 Console 评论弹窗复用的 `use-user-agent` 迁移至 [use-user-agent.ts](ui/console-src/modules/contents/comments/composables/use-user-agent.ts)，并更新 [CommentDetailModal.vue](ui/console-src/modules/contents/comments/components/CommentDetailModal.vue)、[ReplyDetailModal.vue](ui/console-src/modules/contents/comments/components/ReplyDetailModal.vue) 及测试文件；简化 [attachments/module.ts](ui/console-src/modules/contents/attachments/module.ts) 去除 `@uc` 回退组件。
   - 更新 [permission.ts](ui/console-src/router/guards/permission.ts)（无控制台权限时不再跳 `/uc`，改为 `/`）及对应单测 [guards.spec.ts](ui/src/router/guards.spec.ts)。
2. **将多用户/角色/第三方登录替换为单管理员个人资料页**：
   - 删除 `ui/console-src/modules/system/roles/`、`ui/console-src/modules/system/auth-providers/` 以及 `users/` 中的多用户管理文件（`UserList.vue`、`UserCreationModal.vue`、`GrantPermissionModal.vue`、`RolesView.vue`、`UserListItem.vue`、`use-role.ts`、`use-user.ts`）。
   - 重构 [users/module.ts](ui/console-src/modules/system/users/module.ts)、[UserDetail.vue](ui/console-src/modules/system/users/UserDetail.vue) 与 [tabs/Detail.vue](ui/console-src/modules/system/users/tabs/Detail.vue)：注册单一的 `/profile`（`Profile`）路由，保留管理员个人资料编辑（`UserEditingModal`）、头像上传与密码修改（`UserPasswordChangeModal`），移除角色展示与 `/uc` 外链。
   - 更新 [UserProfileBanner.vue](ui/src/layouts/UserProfileBanner.vue)、[MobileMenu.vue](ui/src/layouts/MobileMenu.vue) 与多语言文件（`ui/src/locales/{en,es,zh-CN,zh-TW}.json`），将个人资料入口指向 Console 内 `Profile` 路由，并移除 `/logout/impersonate`。
   - 从 [BasicLayout.vue](ui/console-src/layouts/BasicLayout.vue) 移除 `ImpersonationBanner.vue`（并删除该组件）；清理 [AttachmentListItem.vue](ui/console-src/modules/contents/attachments/components/AttachmentListItem.vue)、[PostContributorList.vue](ui/src/components/user/PostContributorList.vue) 及命令面板（[global-search-providers.ts](ui/console-src/components/command-palette/global-search-providers.ts)、[command-palette-sections.ts](ui/console-src/components/command-palette/command-palette-sections.ts)、[use-command-palette-history.ts](ui/console-src/components/command-palette/use-command-palette-history.ts)）中对已删除 `Users`/`UserDetail` 路由的引用。
3. **清理仪表盘与系统设置中的通知/多用户组件**：
   - 删除 `NotificationWidget.vue` 与 `UserStatsWidget.vue`，更新 [widgets/index.ts](ui/console-src/modules/dashboard/widgets/index.ts)、[widgets/defaults.ts](ui/console-src/modules/dashboard/widgets/defaults.ts) 与 [QuickActionWidget.vue](ui/console-src/modules/dashboard/widgets/presets/core/quick-action/QuickActionWidget.vue)，移除 `core:user:stats`、`core:notifications`、`core:new-user`、`core:user-center`。
   - 删除 `ui/console-src/modules/system/settings/tabs/Notifications.vue` 与 `NotificationSetting.vue`，并在 [SystemSettings.vue](ui/console-src/modules/system/settings/SystemSettings.vue) 中移除通知设置标签页。
   - 未手动修改 `ui/packages/api-client/src/`。

---

## 4. 构建、测试与实时验证结果

|     检查项      |                                    执行命令 / 环境                                     |                              结果                              |
|--------------|----------------------------------------------------------------------------------|--------------------------------------------------------------|
| 前端 Typecheck | `pnpm -C ui typecheck`                                                           | 通过（12/12 tasks）                                              |
| 前端 Lint      | `pnpm -C ui lint`                                                                | 通过（8/8 tasks，0 warnings）                                     |
| 前端单元测试       | `pnpm -C ui test:unit`                                                           | 通过（12/12 tasks）                                              |
| 前端生产构建       | `pnpm -C ui build`                                                               | 通过（8/8 tasks，生成 `ui/build/dist/ui/console.html`，无 `uc.html`） |
| 主题前端构建       | `themes/theme-digital-garden`: `npm run build`                                   | 通过（`tsc --noEmit && vite build`，产出 `templates/assets/main.{css,js}`） |
| 后端格式与全量测试   | Docker `eclipse-temurin:21-jdk`: `./gradlew :application:spotlessJavaCheck :application:test :application:bootJar -x :ui:doBuild` | 通过（2571 个用例：0 failures, 0 errors, 3 skipped，含 14 个 Garden 测试） |
| 实时容器 HTTP 验证 | 容器 `personal-blog-preview`（端口 `18090:8090`，数据卷 `personal-blog-data`）             | 全部通过（见下）                                                     |

实时接口验证详情（已完成站点初始化 `admin` / `Admin123456!`、启动自动播种并激活 `theme-digital-garden` v1.0.2）：
- **公开前台开放性**：未登录访问 `/`、`/apis/api.content.halo.run/v1alpha1/posts` 与数字花园公开接口（`/apis/api.garden.halo.run/v1alpha1/{memos,bookmarks,profile}`）均返回 `200 OK`，`POST /apis/api.garden.halo.run/v1alpha1/memos/{name}/reactions` 匿名点赞正常计数；页面不含 `/signup` 或 `/uc` 入口。
- **已裁剪路由收敛**：`/signup`、`/password-reset/email`、`/login/impersonate` 均返回 `404`；`/uc` HTML 请求 `302` 重定向至 `/console`，JSON 请求返回 `404`。
- **后台鉴权、管理台与插件接口**：未登录访问 `/console`（HTML）与 `/apis/api.console.halo.run/v1alpha1/garden/memos` 均 `302` 跳转至 `/login`；管理员登录后 `/console/garden/{memos,bookmarks,profile}` 页面正常渲染，后台增删改查实时同步至前台展示，容器日志无异常报错。

---

## 5. 数字花园前台主题与前后端扩展模块（`theme-digital-garden` + `garden`）

- **设计规范（`.stitch/`）**：
  - [DESIGN.md](.stitch/DESIGN.md)、[SITE.md](.stitch/SITE.md)：Swiss Minimalist + 1px Hairline Bento Grid（浅 `#FAFAFA`/`#FFFFFF`、深 `#09090B`/`#111113`、冷翠绿 `#10B981`、`Inter` + `JetBrains Mono` `tabular-nums`）。
- **Halo 2.x 前台主题（`themes/theme-digital-garden/`）**：
  - 基于 Vite + React 19 + TailwindCSS v4 + Lucide Icons，完整覆盖首页 Bento、文章列表与详情阅读（TOC / 代码高亮复制 / Callout / 图片灯箱 / 喜欢计数）、本地交互工具箱（JSON 格式化校验、时间戳转换、Prompt 拼接、Base64/URL 编解码）、碎碎念时间轴与热力图、书签导航及关于页。
  - 通过 [useGardenData.ts](themes/theme-digital-garden/src/hooks/useGardenData.ts) 对接后端 `/apis/api.garden.halo.run/v1alpha1/{memos,bookmarks,profile}` 及点赞接口，并提供本地 Mock 离线兜底；[layout.html](themes/theme-digital-garden/templates/layout.html) 使用 `?v=${theme.spec.version}` 进行资源缓存破坏。
  - 主题构建与打包上传步骤：
    ```bash
    cd themes/theme-digital-garden && npm ci && npm run build
    # 将 theme.yaml、settings.yaml 与 templates/ 打包为 zip 后在 /console「外观 -> 主题」上传升级
    ```
- **后端扩展模型与接口（`application/src/main/java/run/halo/app/garden/`）**：
  - 自定义扩展模型 `GardenMemo`、`GardenBookmark`、`GardenProfile`（于 [SchemeInitializer.java](application/src/main/java/run/halo/app/infra/SchemeInitializer.java) 注册，首次启动由 [GardenDataInitializer.java](application/src/main/java/run/halo/app/garden/GardenDataInitializer.java) 自动播种示例数据）。
  - [GardenPublicEndpoint.java](application/src/main/java/run/halo/app/garden/endpoint/GardenPublicEndpoint.java)（`/apis/api.garden.halo.run/v1alpha1/...`，在 [role-template-anonymous.yaml](application/src/main/resources/extensions/role-template-anonymous.yaml) 开放匿名访问）与 [GardenConsoleEndpoint.java](application/src/main/java/run/halo/app/garden/endpoint/GardenConsoleEndpoint.java)（`/apis/api.console.halo.run/v1alpha1/garden/...`，需管理员鉴权）。
- **管理台适配（`ui/console-src/modules/garden/`）**：
  - 在 `/console` 侧边栏新增「数字花园」分组，包含 `Memos`（`/console/garden/memos`）、`Bookmarks`（`/console/garden/bookmarks`）和 `Garden & Toolbox`（`/console/garden/profile`），配套四语种国际化键。

---

## 6. 接手方本地预览与后续事项

- **当前机器实时预览容器**：
  - 前台地址：`http://127.0.0.1:18090`
  - 后台地址：`http://127.0.0.1:18090/console`
  - 验证期测试账号：`admin` / `Admin123456!`（部署到 Ubuntu 生产环境时请重新初始化并使用强密码）
  - 停止/清理预览容器：`docker rm -f personal-blog-preview && docker volume rm personal-blog-data`
- **接手后续建议**：
  1. **数字花园内容维护**：登录后可在 `/console` 左侧「数字花园」维护个人资料、当下焦点（Now）、工具箱条目、技术栈、装备、时间线、友链、碎碎念与导航书签；可在「外观 -> 主题」直接管理 `Digital Garden` 主题。
  2. **插件扩展**：可在 `/console` 的「系统 -> 插件」直接上传 `.jar` 插件包进行功能扩展（插件系统已完整保留）。
  3. **生产数据与外部数据库**：当前默认使用内置 H2（持久化在 `/root/.halo2`）；如在 Ubuntu + 1Panel 生产环境流量较高，建议在 1Panel 启动 PostgreSQL/MySQL 并通过环境变量切换数据源。

