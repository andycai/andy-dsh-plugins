/**
 * Browser half of the build center: the sidebar entry and the five pages —
 * builds, projects & profiles, schedules, machines, and the settings dialog.
 *
 * It talks to the Host half over `/_unity-ci/api` and streams live build logs
 * over `/_unity-ci/ws`. Both are fenced by DSH's own browser authentication.
 * The page ships its own markup and styles, uses only `--dsw-alias-*` theme
 * tokens, and imports no Harness Client package.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-unity-ci',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'unityCi'
    const PANEL_ID = 'unity-ci'
    const API = '_unity-ci/api'

    /* ------------------------------------------------------------------ */
    /* Copy                                                                */
    /* ------------------------------------------------------------------ */

    const zh = {
      panel: '构建中心',
      appTitle: '构建中心',
      appSubtitle: '点一次，拿到一个能装到手机上的包。',
      tabBuilds: '构建',
      tabProjects: '项目与方案',
      tabSchedules: '定时任务',
      tabMachines: '构建机',
      settings: '设置',
      connected: '实时连接',
      disconnected: '连接断开',
      reconnecting: '正在重连',

      all: '全部',
      loading: '正在加载…',
      loadFailed: '无法读取构建中心的数据。',
      authExpired: 'DSH 的登录状态已失效，请重新打开这个页面登录后再试。',
      renderFailed: '这个页面渲染失败，已拦截以免整页空白。',
      retry: '重试',
      cancel: '取消',
      save: '保存',
      saving: '正在保存…',
      close: '关闭',
      delete: '删除',
      edit: '编辑',
      duplicate: '复制',
      build: '构建',
      back: '返回',
      never: '从未',
      unknown: '未知',
      adminOnly: '该操作需要管理员权限。',
      requestFailed: '操作失败，请重试。',
      saved: '已保存。',
      deleted: '已删除。',
      confirm: '确认',
      justNow: '刚刚',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      seconds: '{n} 秒',
      hourMinute: '{n} 小时 {m} 分',

      statusAll: '全部状态',
      statusActive: '进行中',
      statusQueued: '排队中',
      statusFetching: '拉取代码',
      statusUploading: '上传中',
      statusSuccess: '成功',
      statusFailed: '失败',
      statusCanceled: '已取消',
      envTest: '测试环境',
      envProd: '生产环境',
      envLabel: '环境',
      params: '参数',
      statusBuilding: '构建中',
      envShortProd: 'prod',
      catCompile: '编译错误',
      catImport: '资源导入失败',
      catSigning: '签名或证书',
      catLicense: '许可证',
      catDisk: '磁盘不足',
      catUpload: '上传失败',
      catTimeout: '超时',
      catUnknown: '其他',
      triggerManual: '手动',
      triggerSchedule: '定时',
      triggerRerun: '重跑',
      triggerDemo: '演示',

      buildsTitle: '构建列表',
      buildsSubtitle: '所有构建的流式记录，点击任意一行查看日志与产物。',
      quickBuild: '快速构建',
      quickBuildHint: '选择一个方案立即入队，无需填写任何参数。',
      searchBuilds: '搜索 commit、版本、触发人',
      filterProject: '项目',
      filterProfile: '方案',
      emptyBuilds: '还没有任何构建。',
      noMatchBuilds: '没有匹配的构建。',
      statToday: '今日构建',
      statSuccess: '近 7 天成功率',
      statAverage: '平均出包耗时',
      statActive: '进行中',
      noFailure: '没有失败记录',
      logLink: '日志',
      viewDetail: '详情',
      download: '下载',
      scan: '扫码安装',
      rerun: '重跑这次',
      cancelBuild: '取消构建',
      queuedNote: '排队中，等待构建机空闲',
      buildQueued: '构建已入队。',
      duplicateWarning: '5 分钟内已触发过构建 #{n}，仍然已入队。',

      buildParams: '构建参数',
      buildParamsHint: '不填任何参数，直接点「开始构建」也可以。',
      branchOverride: '分支覆盖',
      versionLabel: '版本号',
      noteLabel: '构建备注',
      notePlaceholder: '例如：修复战斗同步后验证',
      commitLabel: '用指定 commit 或分支构建',
      commitPlaceholder: 'commit SHA 或分支名，留空则用方案默认分支',
      startBuild: '开始构建',
      prodConfirmTitle: '生产环境构建需要确认',
      prodConfirmBody: '这会占用构建机并可能产生对外分发的包，确认继续？',
      iUnderstand: '我确认，开始构建',
      paramsHint: '需改参数时才展开抽屉，日常构建直接点「构建」。',

      detailTitle: '构建详情',
      tabLog: '日志',
      tabArtifact: '产物',
      tabMeta: '元信息',
      metaBuild: '构建信息',
      metaProfile: '构建方案',
      metaMachine: '构建机',
      metaUnity: 'Unity 版本',
      metaDuration: '耗时',
      metaCache: 'Library 缓存',
      metaCommit: 'commit',
      cacheHit: '缓存命中',
      cacheMiss: '缓存未命中（全量导入）',
      cacheRestore: '恢复耗时',
      cacheSize: '缓存体积',
      cacheWarmNote: '同一方案复用独立缓存目录，命中时同盘 move 恢复；空壳缓存按未命中处理。',
      failureTitle: '失败原因',
      failureFirstLine: '首行错误',
      jumpToError: '跳到错误行',
      jumpToBottom: '跳到最新',
      follow: '自动跟随',
      logSearchPlaceholder: '搜索日志，支持正则',
      regex: '正则',
      matchCount: '{n} 处匹配',
      noMatches: '没有匹配',
      prevMatch: '上一处',
      nextMatch: '下一处',
      logEmpty: '构建还没有输出日志。',
      artifactTitle: '产物',
      artifactEmpty: '构建成功后这里会出现下载按钮和二维码。',
      artifactPruned: '该产物已被保留策略清理，只能查看日志。',
      artifactName: '文件名',
      artifactSize: '包体大小',
      artifactDelta: '相比上一次',
      artifactVersion: '版本号',
      artifactTime: '生成时间',
      artifactDownload: '下载产物',
      artifactQr: '手机扫码安装',
      bigger: '增大 {v}',
      smaller: '减少 {v}',
      sameSize: '与上次持平',
      firstArtifact: '这是该方案的第一个产物',
      demoArtifactNote: '当前连接的是演示执行器，下载得到的是包含构建清单与完整日志的真实 ZIP 包。',
      licenseHint: '许可证不可用：构建脚本里应固定「激活 → 构建 → 归还」三步，并检查上一次构建是否归还了席位。',
      diskHint: '磁盘不足：构建机的 Library 与 IL2CPP 产物最容易撑爆磁盘，先清理缓存再重试。',
      signingHint: '签名失败：检查 mac-build-01 上的证书与 provisioning profile。',
      compileHint: '编译错误：定位到第一个 error CS 后，回到本地用同一 Unity 版本复现。',
      importHint: '资源导入失败：这次缓存已标记为冷，下次会全量导入。',
      uploadHint: '上传失败：检查蒲公英 App Key / OSS 凭据与网络。',
      timeoutHint: '构建超时：可以在方案里提高单次超时，或先排查卡住的资源导入。',
      unknownHint: '未归类的失败：查看日志最后 200 行。',

      projectsTitle: '项目与方案',
      projectsSubtitle: '一个项目对应一个 Unity 仓库；方案描述「打什么包」，复制一份改两个字段就能出新方案。',
      addProject: '新建项目',
      addProfile: '新建方案',
      editProject: '编辑项目',
      deleteProject: '删除项目',
      projectName: '项目名',
      projectDesc: '项目说明',
      repo: '仓库',
      repoPlaceholder: 'git@gitlab.example.com:game/client.git',
      defaultBranch: '默认分支',
      unityVersion: 'Unity 版本',
      notifyChannel: '通知渠道',
      notifyWecom: '企业微信',
      notifyDingtalk: '钉钉',
      notifyFeishu: '飞书',
      notifyNone: '不通知',
      webhookUrl: 'Webhook URL',
      onCall: '值班人',
      onCallHint: '定时构建失败时 @ 这些人，逗号分隔',
      noProfiles: '这个项目还没有构建方案。',
      profileCount: '{n} 个方案',
      runBuild: '构建',
      profileName: '方案名称',
      profileBranch: '分支',
      platform: '目标平台',
      executeMethod: '构建脚本入口',
      executeMethodHint: '-executeMethod 的 C# 静态方法',
      development: 'Development Build',
      machineTag: '构建机标签',
      machineTagHint: 'iOS 必须使用 macOS 构建机',
      artifactTemplate: '产物命名模板',
      artifactTemplateHint: '可用变量：{project} {platform} {env} {buildNo} {sha7} {version} {date}',
      uploadTarget: '上传目标',
      uploadLocal: '仅后台下载',
      uploadPgyer: '蒲公英',
      uploadOss: '内网 OSS / MinIO',
      appKey: 'App Key',
      bucket: 'Bucket',
      timeoutMinutes: '单次超时（分钟）',
      keepArtifacts: '保留最近 N 个产物',
      lastBuild: '最近构建',
      neverBuilt: '还没构建过',
      noProject: '先新建一个项目。',
      deleteProjectConfirm: '删除项目「{name}」？项目下的方案必须为空。',
      deleteProfileConfirm: '删除方案「{name}」及其定时规则？历史构建记录会保留。',
      profileHasActiveBuild: '该方案有正在进行的构建，无法删除。',
      projectHasProfiles: '项目下还有构建方案，无法删除。',
      duplicateProfile: '已复制方案，改两个字段就得到一个新方案。',

      schedulesTitle: '定时任务',
      schedulesSubtitle: '一个定时规则就是「选一个方案 + 设一个 cron」，不需要理解更多概念。',
      addSchedule: '新建定时任务',
      editSchedule: '编辑定时任务',
      scheduleName: '规则名称',
      preset: '常用模板',
      cron: 'cron 表达式',
      cronHint: '格式：分 时 日 月 周（本机时区）',
      cronInvalid: 'cron 表达式无效：{reason}',
      skipNoChanges: '同一 commit 已成功构建过：跳过',
      alwaysBuild: '同一 commit 仍然构建',
      noChangePolicy: '无变更时的行为',
      nextRun: '下次执行',
      lastRuns: '最近 5 次执行',
      runNow: '立即执行',
      enabled: '已启用',
      paused: '已暂停',
      runQueued: '已入队',
      runSkipped: '跳过',
      runFailed: '失败',
      runSuccess: '成功',
      noRuns: '还没有执行记录',
      onCallForSchedule: '失败时 @ 值班人',
      deleteScheduleConfirm: '删除定时规则「{name}」？',
      neverRuns: 'cron 不会触发',
      presetWeekday: '每日构建（工作日 22:00）',
      presetDaily: '每日构建（每天 06:00）',
      presetEvery4h: '每 4 小时一次',
      presetFriday: '每周五封版包',
      presetCustom: '自定义 cron',

      machinesTitle: '构建机',
      machinesSubtitle: '固定几台机器，按标签调度，单机同一时刻只跑一个 Unity 实例。',
      machineIdle: '空闲',
      machineBusy: '构建中',
      machineOffline: '离线',
      disk: '磁盘',
      diskUsage: '{used} / {total} GB',
      diskWarn: '磁盘使用率超过 80%，先清理 Library 缓存。',
      diskCritical: '磁盘告急，构建很快会失败。',
      libraryCache: 'Library 缓存',
      clearCache: '清理缓存',
      clearCacheConfirm: '清理 {name} 上的 Library 缓存？下次构建会全量导入。',
      cacheCleared: '已清理 {n} GB 缓存，下次构建将冷启动。',
      currentBuild: '当前任务',
      lastSeen: '最近在线',
      machineEmpty: '还没有登记构建机。在设置里接入真实 Runner 后，这里会显示在线状态与磁盘水位。',

      settingsTitle: '设置',
      settingsSubtitle: '权限、通知与保留策略。权限页塞进这里，不做独立页面。',
      settingsUser: '当前用户',
      userRole: '权限',
      roleAdmin: '管理员',
      roleMember: '普通成员',
      roleHint: '管理员可以改项目、方案、定时任务和设置；普通成员可以构建、看日志、下载产物。',
      retentionTitle: '保留策略',
      defaultRetention: '每个方案默认保留最近 N 个成功产物',
      retentionHint: '失败构建只留日志，不留产物。',
      successNotify: '成功通知',
      successPolicyAll: '每次成功都通知',
      successPolicyProd: '仅 prod 与定时构建（默认）',
      successPolicyOff: '不发送成功通知',
      failureNotify: '失败通知始终发送，并 @ 值班人或触发人。',
      deliverWebhooks: '实际发送 Webhook',
      deliverHint: '关闭时仍会记录通知内容与跳过原因，方便先接通再打开。',
      notificationsTitle: '通知记录',
      notificationsEmpty: '还没有通知记录。',
      notificationResend: '重发',
      notificationSent: '已发送',
      notificationSkipped: '未发送',
      notificationFailed: '发送失败',
      notificationPending: '发送中',
      serverTitle: '运行信息',
      serverRunner: '构建执行器',
      serverRunnerSimulated: '模拟执行器（演示数据）',
      serverPace: '演示节奏',
      serverStateFile: '状态文件',
      serverUptime: '已运行',
      dataNote: '状态保存在本机 JSON 文件中，构建日志与策略都在里面；接入真实 Runner 时替换 lib/runner.js 的分发逻辑即可。',

      nameLabel: '名称',
      devYes: '是',
      devNo: '否',
    }

    const en = {
      panel: 'Build center',
      appTitle: 'Build center',
      appSubtitle: 'One click, one installable package.',
      tabBuilds: 'Builds',
      tabProjects: 'Projects',
      tabSchedules: 'Schedules',
      tabMachines: 'Machines',
      settings: 'Settings',
      connected: 'Live',
      disconnected: 'Disconnected',
      reconnecting: 'Reconnecting',

      all: 'All',
      loading: 'Loading…',
      loadFailed: 'The build center data could not be read.',
      authExpired: 'This DSH page is no longer signed in. Reload the page, sign in, and try again.',
      renderFailed: 'This page failed to render; the error was contained instead of blanking the panel.',
      retry: 'Retry',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
      close: 'Close',
      delete: 'Delete',
      edit: 'Edit',
      duplicate: 'Duplicate',
      build: 'Build',
      back: 'Back',
      never: 'Never',
      unknown: 'Unknown',
      adminOnly: 'This action needs the admin role.',
      requestFailed: 'The action failed. Try again.',
      saved: 'Saved.',
      deleted: 'Deleted.',
      confirm: 'Confirm',
      justNow: 'just now',
      minutesAgo: '{n} min ago',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} d ago',
      seconds: '{n}s',
      hourMinute: '{n}h {m}m',

      statusAll: 'All statuses',
      statusActive: 'Active',
      statusQueued: 'Queued',
      statusFetching: 'Fetching',
      statusUploading: 'Uploading',
      statusSuccess: 'Success',
      statusFailed: 'Failed',
      statusCanceled: 'Canceled',
      envTest: 'Test',
      envProd: 'Production',
      envLabel: 'Environment',
      params: 'Parameters',
      statusBuilding: 'Building',
      envShortProd: 'prod',
      catCompile: 'Compile error',
      catImport: 'Asset import',
      catSigning: 'Signing',
      catLicense: 'Licence',
      catDisk: 'Out of disk',
      catUpload: 'Upload',
      catTimeout: 'Timeout',
      catUnknown: 'Other',
      triggerManual: 'Manual',
      triggerSchedule: 'Scheduled',
      triggerRerun: 'Rerun',
      triggerDemo: 'Demo',

      buildsTitle: 'Builds',
      buildsSubtitle: 'Every build in one stream. Open any row for its logs and artifact.',
      quickBuild: 'Quick build',
      quickBuildHint: 'Pick a profile and it queues immediately, no form.',
      searchBuilds: 'Search commit, version, or who triggered it',
      filterProject: 'Project',
      filterProfile: 'Profile',
      emptyBuilds: 'No builds yet.',
      noMatchBuilds: 'No build matches these filters.',
      statToday: 'Builds today',
      statSuccess: 'Success, last 7 days',
      statAverage: 'Average build time',
      statActive: 'In flight',
      noFailure: 'No failures',
      logLink: 'Logs',
      viewDetail: 'Details',
      download: 'Download',
      scan: 'Scan to install',
      rerun: 'Rerun',
      cancelBuild: 'Cancel build',
      queuedNote: 'Queued, waiting for a free machine',
      buildQueued: 'Build queued.',
      duplicateWarning: 'Build #{n} was triggered within 5 minutes; this one is queued anyway.',

      buildParams: 'Build parameters',
      buildParamsHint: 'You can also start it without filling anything in.',
      branchOverride: 'Branch override',
      versionLabel: 'Version',
      noteLabel: 'Note',
      notePlaceholder: 'For example: verifying the battle sync fix',
      commitLabel: 'Build a specific commit or branch',
      commitPlaceholder: 'Commit SHA or branch name; empty uses the profile branch',
      startBuild: 'Start build',
      prodConfirmTitle: 'Confirm the production build',
      prodConfirmBody: 'This occupies a build machine and may produce a package that gets distributed. Continue?',
      iUnderstand: 'Confirm and build',
      paramsHint: 'Expand the drawer only to change parameters; the everyday path is the Build button.',

      detailTitle: 'Build detail',
      tabLog: 'Log',
      tabArtifact: 'Artifact',
      tabMeta: 'Metadata',
      metaBuild: 'Build',
      metaProfile: 'Profile',
      metaMachine: 'Machine',
      metaUnity: 'Unity version',
      metaDuration: 'Duration',
      metaCache: 'Library cache',
      metaCommit: 'commit',
      cacheHit: 'Cache hit',
      cacheMiss: 'Cache miss (cold import)',
      cacheRestore: 'Restore time',
      cacheSize: 'Cache size',
      cacheWarmNote: 'Each profile has its own cache directory, restored with a same-volume move; an empty shell counts as a miss.',
      failureTitle: 'Failure',
      failureFirstLine: 'First error',
      jumpToError: 'Jump to error',
      jumpToBottom: 'Jump to latest',
      follow: 'Follow',
      logSearchPlaceholder: 'Search logs, regex allowed',
      regex: 'Regex',
      matchCount: '{n} matches',
      noMatches: 'No matches',
      prevMatch: 'Previous',
      nextMatch: 'Next',
      logEmpty: 'This build has no log output yet.',
      artifactTitle: 'Artifact',
      artifactEmpty: 'The download button and QR code appear here after a successful build.',
      artifactPruned: 'The retention policy pruned this artifact; only the log remains.',
      artifactName: 'File name',
      artifactSize: 'Package size',
      artifactDelta: 'Versus previous',
      artifactVersion: 'Version',
      artifactTime: 'Produced at',
      artifactDownload: 'Download artifact',
      artifactQr: 'Scan to install',
      bigger: '{v} larger',
      smaller: '{v} smaller',
      sameSize: 'Same size as before',
      firstArtifact: 'First artifact for this profile',
      demoArtifactNote: 'The simulated runner is active, so the download is a real ZIP containing the build manifest and the full log.',
      licenseHint: 'Licence unavailable: the build script must always activate, build, and return the seat, and the previous build may not have returned it.',
      diskHint: 'Out of disk: Library and IL2CPP output fill these machines; clear the cache and retry.',
      signingHint: 'Signing failed: check the certificate and provisioning profile on mac-build-01.',
      compileHint: 'Compile error: jump to the first error CS and reproduce locally on the same Unity version.',
      importHint: 'Asset import failed: this cache is now cold and the next build will reimport everything.',
      uploadHint: 'Upload failed: check the pgyer app key / OSS credentials and the network.',
      timeoutHint: 'Timed out: raise the profile timeout, or look for a stuck import first.',
      unknownHint: 'Unclassified failure: read the last 200 lines of the log.',

      projectsTitle: 'Projects and profiles',
      projectsSubtitle: 'A project is a Unity repository; a profile says what to build. Duplicate one, change two fields, and you have a new profile.',
      addProject: 'New project',
      addProfile: 'New profile',
      editProject: 'Edit project',
      deleteProject: 'Delete project',
      projectName: 'Project name',
      projectDesc: 'Description',
      repo: 'Repository',
      repoPlaceholder: 'git@gitlab.example.com:game/client.git',
      defaultBranch: 'Default branch',
      unityVersion: 'Unity version',
      notifyChannel: 'Notification channel',
      notifyWecom: 'WeCom',
      notifyDingtalk: 'DingTalk',
      notifyFeishu: 'Feishu',
      notifyNone: 'None',
      webhookUrl: 'Webhook URL',
      onCall: 'On call',
      onCallHint: 'Mentioned when a scheduled build fails, comma separated',
      noProfiles: 'This project has no profiles yet.',
      profileCount: '{n} profiles',
      runBuild: 'Build',
      profileName: 'Profile name',
      profileBranch: 'Branch',
      platform: 'Target platform',
      executeMethod: 'Build entry point',
      executeMethodHint: 'The C# static method passed to -executeMethod',
      development: 'Development build',
      machineTag: 'Machine tag',
      machineTagHint: 'iOS must run on a macOS machine',
      artifactTemplate: 'Artifact name template',
      artifactTemplateHint: 'Variables: {project} {platform} {env} {buildNo} {sha7} {version} {date}',
      uploadTarget: 'Upload target',
      uploadLocal: 'Backend download only',
      uploadPgyer: 'pgyer',
      uploadOss: 'Internal OSS / MinIO',
      appKey: 'App key',
      bucket: 'Bucket',
      timeoutMinutes: 'Timeout (minutes)',
      keepArtifacts: 'Keep the last N artifacts',
      lastBuild: 'Last build',
      neverBuilt: 'Never built',
      noProject: 'Create a project first.',
      deleteProjectConfirm: 'Delete project "{name}"? It must have no profiles.',
      deleteProfileConfirm: 'Delete profile "{name}" and its schedules? Build history stays.',
      profileHasActiveBuild: 'This profile has a build in flight and cannot be deleted.',
      projectHasProfiles: 'The project still has profiles.',
      duplicateProfile: 'Profile duplicated; change two fields to get a new variant.',

      schedulesTitle: 'Schedules',
      schedulesSubtitle: 'A rule is a profile plus a cron. Nothing else to learn.',
      addSchedule: 'New schedule',
      editSchedule: 'Edit schedule',
      scheduleName: 'Rule name',
      preset: 'Template',
      cron: 'Cron expression',
      cronHint: 'Five fields: minute hour day-of-month month day-of-week (server time zone)',
      cronInvalid: 'Invalid cron: {reason}',
      skipNoChanges: 'Same commit already succeeded: skip',
      alwaysBuild: 'Build the same commit anyway',
      noChangePolicy: 'When nothing changed',
      nextRun: 'Next run',
      lastRuns: 'Last 5 runs',
      runNow: 'Run now',
      enabled: 'Enabled',
      paused: 'Paused',
      runQueued: 'Queued',
      runSkipped: 'Skipped',
      runFailed: 'Failed',
      runSuccess: 'Success',
      noRuns: 'No runs yet',
      onCallForSchedule: 'Mention on-call on failure',
      deleteScheduleConfirm: 'Delete schedule "{name}"?',
      neverRuns: 'This cron never fires',
      presetWeekday: 'Weekday build (22:00)',
      presetDaily: 'Daily build (06:00)',
      presetEvery4h: 'Every 4 hours',
      presetFriday: 'Friday release build',
      presetCustom: 'Custom cron',

      machinesTitle: 'Machines',
      machinesSubtitle: 'A few fixed machines, dispatched by tag, one Unity instance at a time.',
      machineIdle: 'Idle',
      machineBusy: 'Busy',
      machineOffline: 'Offline',
      disk: 'Disk',
      diskUsage: '{used} / {total} GB',
      diskWarn: 'Disk is above 80%; clear the Library cache.',
      diskCritical: 'Disk is critical; builds will start failing.',
      libraryCache: 'Library cache',
      clearCache: 'Clear cache',
      clearCacheConfirm: 'Clear the Library cache on {name}? The next build will reimport everything.',
      cacheCleared: 'Freed {n} GB; the next build starts cold.',
      currentBuild: 'Current build',
      lastSeen: 'Last seen',
      machineEmpty: 'No machines registered yet. Real runners report in here once connected.',

      settingsTitle: 'Settings',
      settingsSubtitle: 'Permissions, notifications and retention. The permission page lives here, not on its own page.',
      settingsUser: 'Current user',
      userRole: 'Role',
      roleAdmin: 'Admin',
      roleMember: 'Member',
      roleHint: 'Admins change projects, profiles, schedules and settings; members build, read logs and download artifacts.',
      retentionTitle: 'Retention',
      defaultRetention: 'Keep the last N successful artifacts per profile',
      retentionHint: 'Failed builds keep their log and no artifact.',
      successNotify: 'Success notifications',
      successPolicyAll: 'Every success',
      successPolicyProd: 'prod and scheduled builds only (default)',
      successPolicyOff: 'No success notifications',
      failureNotify: 'Failure notifications always send and mention the on-call person or the person who triggered the build.',
      deliverWebhooks: 'Actually send webhooks',
      deliverHint: 'When off, the record and skip reason are still stored, so you can wire it up before enabling delivery.',
      notificationsTitle: 'Notification records',
      notificationsEmpty: 'No notifications yet.',
      notificationResend: 'Resend',
      notificationSent: 'Sent',
      notificationSkipped: 'Skipped',
      notificationFailed: 'Failed',
      notificationPending: 'Sending',
      serverTitle: 'Runtime',
      serverRunner: 'Runner',
      serverRunnerSimulated: 'Simulated runner (demo data)',
      serverPace: 'Demo pace',
      serverStateFile: 'State file',
      serverUptime: 'Uptime',
      dataNote: 'State lives in a local JSON file, including logs and policies. Connect a real runner by replacing the dispatch in lib/runner.js.',

      nameLabel: 'Name',
      devYes: 'Yes',
      devNo: 'No',
    }

    /* ------------------------------------------------------------------ */
    /* Styles                                                              */
    /* ------------------------------------------------------------------ */

    const STYLES = `
.uci-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.55;
}
.uci-top {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  padding: 12px clamp(16px, 3vw, 32px);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  flex: none;
}
[data-platform='darwin'] .uci-top { padding-top: calc(12px + var(--dsh-frame-top-clearance, 0px)); }
.uci-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.uci-logo { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); flex: none; }
.uci-brand-text { min-width: 0; }
.uci-brand-title { font-size: 14.5px; font-weight: 650; letter-spacing: -.01em; white-space: nowrap; }
.uci-brand-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.uci-tabs { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.uci-tab {
  font: inherit; font-size: 13px; font-weight: 550;
  color: var(--dsw-alias-label-secondary);
  background: transparent; border: 0; cursor: pointer;
  padding: 6px 11px; border-radius: 8px; white-space: nowrap;
}
.uci-tab:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.uci-tab[data-active='true'] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); color: var(--dsw-alias-brand-primary); font-weight: 620; }
.uci-top-right { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.uci-conn { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.uci-conn-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.uci-conn[data-on='true'] .uci-conn-dot { background: var(--dsw-alias-state-success-primary); }
.uci-conn[data-on='false'] .uci-conn-dot { background: var(--dsw-alias-state-warn-primary); }
.uci-user {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12.5px; padding: 3px 9px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.uci-user b { color: var(--dsw-alias-label-primary); font-weight: 600; }

.uci-btn {
  font: inherit; font-size: 13px; font-weight: 600;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 6px 12px; border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  cursor: pointer; white-space: nowrap;
  transition: border-color .12s ease, background .12s ease;
}
.uci-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.uci-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.uci-btn[disabled] { opacity: .5; cursor: default; }
.uci-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.uci-btn-primary:hover { filter: brightness(1.08); }
.uci-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.uci-btn-ghost:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-color: transparent; }
.uci-btn-danger { color: var(--dsw-alias-state-error-primary); }
.uci-btn-sm { font-size: 12px; padding: 3px 9px; border-radius: 7px; }
.uci-btn-icon { padding: 5px; width: 30px; height: 30px; }
.uci-btn-pill { border-radius: 999px; padding: 4px 12px; font-size: 12.5px; }
.uci-btn[data-tone='success'] { color: var(--dsw-alias-state-success-primary); }

.uci-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.uci-scroll { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
.uci-content { max-width: 1160px; margin: 0 auto; padding: 22px clamp(16px, 3vw, 32px) 56px; box-sizing: border-box; }
.uci-page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
.uci-h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; letter-spacing: -.01em; }
.uci-sub { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; max-width: 72ch; }
.uci-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.uci-h2 { margin: 0; font-size: 14px; font-weight: 620; }
.uci-muted { color: var(--dsw-alias-label-secondary); }
.uci-small { font-size: 12px; }
.uci-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.uci-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.uci-spacer { flex: 1; }

.uci-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); padding: 16px 18px; min-width: 0; }
.uci-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.uci-card-title { margin: 0; font-size: 14px; font-weight: 620; }
.uci-stack { display: grid; gap: 12px; }
.uci-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 860px) { .uci-grid-2 { grid-template-columns: minmax(0, 1fr); } }

.uci-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
@media (max-width: 900px) { .uci-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.uci-stat { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; min-width: 0; }
.uci-stat-value { font-size: 20px; font-weight: 600; line-height: 1.25; font-variant-numeric: tabular-nums; }
.uci-stat-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }
.uci-stat-extra { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 6px; display: flex; gap: 6px; flex-wrap: wrap; }

.uci-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.uci-chips { display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.uci-chip { font: inherit; font-size: 12.5px; padding: 4px 10px; border-radius: 7px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; white-space: nowrap; }
.uci-chip:hover { color: var(--dsw-alias-label-primary); }
.uci-chip[data-active='true'] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,.12); font-weight: 600; }
.uci-field { display: grid; gap: 4px; min-width: 0; }
.uci-label { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.uci-help { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin: 0; }
.uci-input, .uci-select, .uci-textarea {
  font: inherit; font-size: 13px; height: 34px; padding: 0 10px; box-sizing: border-box;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); min-width: 0;
}
.uci-textarea { height: auto; min-height: 72px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.uci-input:focus, .uci-select:focus, .uci-textarea:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.uci-search { position: relative; display: inline-flex; align-items: center; }
.uci-search svg { position: absolute; left: 9px; color: var(--dsw-alias-label-secondary); pointer-events: none; }
.uci-search .uci-input { padding-left: 30px; width: 260px; }
@media (max-width: 700px) { .uci-search .uci-input { width: 100%; } }

.uci-builds { display: grid; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
.uci-build {
  display: grid; grid-template-columns: 14px minmax(0, 1fr) auto auto;
  gap: 12px; align-items: center;
  padding: 11px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  cursor: pointer; background: transparent; text-align: left; border-left: 0; border-right: 0; border-top: 0;
  color: inherit; font: inherit; width: 100%;
}
.uci-build:last-child { border-bottom: 0; }
.uci-build:hover { background: var(--dsw-alias-bg-layer-2); }
.uci-build:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.uci-build-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-idle-primary) 16%, transparent); }
.uci-build-dot[data-tone='success'] { background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent); }
.uci-build-dot[data-tone='error'] { background: var(--dsw-alias-state-error-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-error-primary) 16%, transparent); }
.uci-build-dot[data-tone='warn'] { background: var(--dsw-alias-state-warn-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); }
.uci-build-dot[data-pulse='true'] { animation: uci-pulse 1.4s ease-in-out infinite; }
@keyframes uci-pulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
.uci-build-main { min-width: 0; }
.uci-build-title { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-weight: 560; min-width: 0; }
.uci-build-title .uci-build-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 42ch; }
.uci-build-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 3px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.uci-build-meta .uci-mono { color: var(--dsw-alias-label-secondary); }
.uci-build-side { text-align: right; font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.uci-build-actions { display: flex; align-items: center; gap: 4px; opacity: .72; }
.uci-build:hover .uci-build-actions { opacity: 1; }
.uci-build-tail { grid-column: 2 / -1; font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: -4px; }
@media (max-width: 780px) {
  .uci-build { grid-template-columns: 14px minmax(0, 1fr); }
  .uci-build-side { grid-column: 2; text-align: left; }
  .uci-build-actions { grid-column: 2; }
  .uci-build-tail { grid-column: 2; }
}

.uci-pill { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.uci-pill[data-tone='success'] { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.uci-pill[data-tone='error'] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.uci-pill[data-tone='warn'] { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.uci-pill[data-tone='brand'] { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }

.uci-empty { padding: 40px 20px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 13px; }

.uci-detail { display: grid; gap: 14px; }
.uci-detail-head { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.uci-detail-title { margin: 0; font-size: 18px; font-weight: 620; letter-spacing: -.01em; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.uci-detail-meta { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.uci-detail-meta span { display: inline-flex; align-items: center; gap: 4px; }

.uci-failure { border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); border-radius: 12px; padding: 12px 14px; display: grid; gap: 6px; }
.uci-failure-head { display: flex; align-items: center; gap: 8px; font-weight: 620; color: var(--dsw-alias-state-error-primary); font-size: 13px; }
.uci-failure-line { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; overflow-wrap: anywhere; }
.uci-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); }

.uci-log-card { display: flex; flex-direction: column; min-height: 420px; height: min(64vh, 680px); padding: 0; overflow: hidden; }
.uci-log-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); flex: none; }
.uci-log-toolbar .uci-search .uci-input { width: 230px; height: 30px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
.uci-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); cursor: pointer; user-select: none; }
.uci-toggle input { accent-color: var(--dsw-alias-brand-primary); }
/* The log surface is a theme surface, not a fixed dark console: in light mode a
   dark panel would leave the theme's dark label colour unreadable. */
.uci-log-view { flex: 1; min-height: 0; overflow: auto; background: var(--dsw-alias-bg-base); padding: 8px 0; }
.uci-log { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.62; }
.uci-log-line { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 12px; padding: 0 14px; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary); }
.uci-log-line:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); }
.uci-log-seq { color: var(--dsw-alias-label-secondary); opacity: .55; text-align: right; user-select: none; font-size: 11px; }
.uci-log-line[data-level='error'] .uci-log-text { color: var(--dsw-alias-state-error-primary); }
.uci-log-line[data-level='warn'] .uci-log-text { color: var(--dsw-alias-state-warn-primary); }
.uci-log-line[data-level='cmd'] .uci-log-text { color: var(--dsw-alias-brand-primary); }
.uci-log-line[data-level='success'] .uci-log-text { color: var(--dsw-alias-state-success-primary); }
.uci-log-line[data-hit='true'] { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 18%, transparent); }
.uci-log-line[data-error='true'] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 22%, transparent); box-shadow: inset 3px 0 0 var(--dsw-alias-state-error-primary); }
.uci-log-line[data-current='true'] { outline: 1px solid var(--dsw-alias-brand-primary); outline-offset: -1px; }
.uci-log mark { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, transparent); color: inherit; border-radius: 2px; padding: 0 1px; }
.uci-log-note { padding: 6px 16px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); border-top: 1px solid var(--dsw-alias-border-l1); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: none; }
.uci-log-empty { display: grid; place-items: center; height: 100%; color: var(--dsw-alias-label-secondary); font-size: 13px; }

.uci-meta-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px 18px; }
.uci-meta-item { min-width: 0; }
.uci-meta-key { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.uci-meta-val { font-size: 13px; overflow-wrap: anywhere; }
.uci-artifact { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 20px; align-items: start; }
@media (max-width: 720px) { .uci-artifact { grid-template-columns: minmax(0, 1fr); } }
.uci-artifact-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.uci-qr { display: grid; justify-items: center; gap: 8px; padding: 12px; border-radius: 12px; background: #fff; border: 1px solid var(--dsw-alias-border-l1); }
.uci-qr img { width: 180px; height: 180px; display: block; }
.uci-qr-caption { font-size: 11.5px; color: #111; text-align: center; max-width: 190px; overflow-wrap: anywhere; }
.uci-delta-up { color: var(--dsw-alias-state-error-primary); }
.uci-delta-down { color: var(--dsw-alias-state-success-primary); }

.uci-project { display: grid; gap: 14px; }
.uci-project-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.uci-project-name { font-size: 15px; font-weight: 620; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.uci-project-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); display: flex; gap: 12px; flex-wrap: wrap; margin-top: 3px; }
.uci-profiles { display: grid; gap: 8px; }
.uci-profile { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: center; padding: 11px 13px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.uci-profile:hover { border-color: var(--dsw-alias-border-l2); }
.uci-profile-main { min-width: 0; }
.uci-profile-name { font-weight: 600; display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.uci-profile-fields { display: flex; gap: 10px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 4px; }
.uci-profile-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.uci-profile-last { grid-column: 1 / -1; font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; border-top: 1px dashed var(--dsw-alias-border-l1); padding-top: 8px; }
.uci-spark { display: inline-flex; gap: 3px; align-items: center; }
.uci-spark i { width: 8px; height: 8px; border-radius: 2px; display: block; background: var(--dsw-alias-state-idle-primary); opacity: .5; }
.uci-spark i[data-tone='success'] { background: var(--dsw-alias-state-success-primary); opacity: 1; }
.uci-spark i[data-tone='error'] { background: var(--dsw-alias-state-error-primary); opacity: 1; }
.uci-spark i[data-tone='warn'] { background: var(--dsw-alias-state-warn-primary); opacity: 1; }

.uci-drawer-scrim, .uci-modal-scrim { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.42); display: flex; }
.uci-drawer-scrim { justify-content: flex-end; }
.uci-drawer { width: min(440px, 100%); height: 100%; background: var(--dsw-alias-bg-layer-1); border-left: 1px solid var(--dsw-alias-border-l1); display: flex; flex-direction: column; box-shadow: -16px 0 40px rgba(0,0,0,.22); animation: uci-slide .18s ease-out; }
@keyframes uci-slide { from { transform: translateX(18px); opacity: .6; } to { transform: none; opacity: 1; } }
.uci-drawer-head, .uci-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 18px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.uci-drawer-body, .uci-modal-body { flex: 1; min-height: 0; overflow: auto; padding: 16px 18px; display: grid; gap: 12px; align-content: start; }
.uci-drawer-foot, .uci-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.uci-modal-scrim { align-items: center; justify-content: center; padding: 24px; }
.uci-modal { width: min(620px, 100%); max-height: min(86vh, 760px); display: flex; flex-direction: column; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; box-shadow: 0 24px 70px rgba(0,0,0,.32); animation: uci-pop .16s ease-out; }
@keyframes uci-pop { from { transform: scale(.985); opacity: .7; } to { transform: none; opacity: 1; } }
.uci-modal-body .uci-grid-2 { gap: 12px; }
.uci-close { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; padding: 4px; border-radius: 7px; display: grid; place-items: center; }
.uci-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }

.uci-switch { position: relative; width: 34px; height: 20px; border-radius: 999px; border: 0; padding: 0; cursor: pointer; background: var(--dsw-alias-border-l2); transition: background .15s ease; flex: none; }
.uci-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s ease; box-shadow: 0 1px 2px rgba(0,0,0,.25); }
.uci-switch[disabled] { opacity: .5; cursor: default; }
.uci-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.uci-switch[aria-checked='true']::after { transform: translateX(14px); }
.uci-switch-labels { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
.uci-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.uci-switch-row:last-child { border-bottom: 0; }

.uci-schedule { display: grid; gap: 12px; }
.uci-schedule-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.uci-cron { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; padding: 1px 7px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.uci-runs { display: grid; gap: 3px; }
.uci-run { display: grid; grid-template-columns: 76px 64px minmax(0, 1fr); gap: 10px; align-items: center; font-size: 11.5px; color: var(--dsw-alias-label-secondary); padding: 3px 0; }
.uci-run-result { font-weight: 600; }
.uci-run[data-result='queued'] .uci-run-result, .uci-run[data-result='success'] .uci-run-result { color: var(--dsw-alias-state-success-primary); }
.uci-run[data-result='failed'] .uci-run-result { color: var(--dsw-alias-state-error-primary); }
.uci-run[data-result='skipped'] .uci-run-result { color: var(--dsw-alias-state-warn-primary); }

.uci-machines { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.uci-machine { display: grid; gap: 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; min-width: 0; }
.uci-machine[data-status='offline'] { opacity: .72; }
.uci-machine-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.uci-machine-name { font-weight: 620; display: flex; align-items: center; gap: 7px; }
.uci-machine-os { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }
.uci-bar { height: 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.uci-bar-fill { height: 100%; border-radius: 999px; background: var(--dsw-alias-state-success-primary); }
.uci-bar-fill[data-tone='warn'] { background: var(--dsw-alias-state-warn-primary); }
.uci-bar-fill[data-tone='error'] { background: var(--dsw-alias-state-error-primary); }
.uci-kv { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 12px; }
.uci-kv span:first-child { color: var(--dsw-alias-label-secondary); }
.uci-tags { display: flex; gap: 4px; flex-wrap: wrap; }

.uci-notify { display: grid; gap: 8px; }
.uci-notify-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: start; padding: 10px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.uci-notify-row:last-child { border-bottom: 0; }
.uci-notify-title { font-size: 12.5px; font-weight: 560; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.uci-notify-summary { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; margin-top: 2px; }

.uci-toasts { position: fixed; right: 20px; bottom: 20px; z-index: 80; display: grid; gap: 8px; max-width: min(380px, calc(100vw - 40px)); }
.uci-toast { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: 10px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font-size: 12.5px; box-shadow: 0 10px 30px rgba(0,0,0,.24); animation: uci-pop .16s ease-out; }
.uci-toast[data-tone='error'] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 55%, transparent); }
.uci-toast[data-tone='success'] { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 55%, transparent); }
.uci-toast[data-tone='warn'] { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, transparent); }

.uci-quick { position: relative; }
.uci-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 40; min-width: 280px; max-height: 320px; overflow: auto; padding: 6px; border-radius: 11px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); box-shadow: 0 16px 40px rgba(0,0,0,.28); }
.uci-menu-group { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); padding: 6px 8px 3px; }
.uci-menu-item { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; font: inherit; font-size: 12.5px; padding: 5px 8px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; }
.uci-menu-item:hover { background: var(--dsw-alias-bg-layer-2); }

@media (prefers-reduced-motion: reduce) {
  .uci-build-dot[data-pulse='true'] { animation: none; }
  .uci-drawer, .uci-modal, .uci-toast { animation: none; }
}
`

    /* ------------------------------------------------------------------ */
    /* Helpers                                                             */
    /* ------------------------------------------------------------------ */

    function makeT(bind) {
      return (key, params) => {
        let text = bind(key)
        if (params !== undefined) text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        return text
      }
    }

    function cx(...parts) {
      return parts.filter(part => typeof part === 'string' && part !== '').join(' ')
    }

    function apiUrl(path) {
      return new URL(`${API}/${path}`, document.baseURI).href
    }

    async function api(path, options = {}) {
      const response = await fetch(apiUrl(path), {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json', ...(options.body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: 'no-store',
      })
      const text = await response.text()
      let value = {}
      let parsed = true
      try {
        value = text === '' ? {} : JSON.parse(text)
      } catch {
        // Not our JSON: the authentication fence answers before the plugin's
        // handlers and writes plain text, so remember that this body is not an
        // API error instead of inventing one.
        parsed = false
      }
      if (!response.ok) {
        const refused = response.status === 401 || response.status === 403
        const code = parsed && typeof value.error === 'string'
          ? value.error
          : refused ? 'unauthenticated' : 'invalid-response'
        const message = parsed
          ? (value.message ?? value.error ?? `HTTP ${String(response.status)}`)
          : refused ? '' : `HTTP ${String(response.status)}`
        const error = new Error(message)
        error.code = code
        error.status = response.status
        throw error
      }
      if (!parsed) {
        const error = new Error(`HTTP ${String(response.status)}`)
        error.code = 'invalid-response'
        error.status = response.status
        throw error
      }
      return value
    }

    /**
     * Explain a failed read in the reader's language.
     *
     * A load failure is kept as `{ code, message }`: `message` is the server's
     * own text when there is one, and `code` names a condition this page can
     * phrase better than the server can — a session the authentication fence
     * refused arrives as plain text with no message of its own.
     * @param {Function} t - namespace-bound translate.
     * @param {{ code?: string, message?: string } | null} failure - recorded failure.
     * @returns {string} the detail to append after the "could not be read" line.
     */
    function failureText(t, failure) {
      if (failure === null || failure === undefined) return ''
      if (failure.code === 'unauthenticated') return t('authExpired')
      return failure.message ?? ''
    }

    function wsUrl() {
      const url = new URL('_unity-ci/ws', document.baseURI)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      return url.href
    }

    function relTime(t, at) {
      if (typeof at !== 'number' || !Number.isFinite(at)) return t('never')
      const seconds = Math.floor((Date.now() - at) / 1000)
      if (seconds < 45) return t('justNow')
      if (seconds < 3600) return t('minutesAgo', { n: Math.max(1, Math.floor(seconds / 60)) })
      const hours = Math.floor(seconds / 3600)
      if (hours < 24) return t('hoursAgo', { n: hours })
      return t('daysAgo', { n: Math.floor(hours / 24) })
    }

    function duration(t, ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—'
      const total = Math.round(ms / 1000)
      if (total < 60) return t('seconds', { n: total })
      const minutes = Math.floor(total / 60)
      if (minutes < 60) return `${String(minutes)}:${String(total % 60).padStart(2, '0')}`
      return t('hourMinute', { n: Math.floor(minutes / 60), m: minutes % 60 })
    }

    function bytes(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—'
      if (value >= 1024 * 1024 * 1024) return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
      if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
      return `${(value / 1024).toFixed(1)} KB`
    }

    function timeText(at) {
      if (typeof at !== 'number' || !Number.isFinite(at)) return '—'
      return new Date(at).toLocaleString('zh-CN', { hour12: false })
    }

    function timeShort(at) {
      if (typeof at !== 'number' || !Number.isFinite(at)) return '—'
      const date = new Date(at)
      const now = new Date()
      const sameDay = date.toDateString() === now.toDateString()
      return sameDay
        ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
        : date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    }

    const STATUS_TONES = {
      queued: 'warn',
      fetching: 'brand',
      uploading: 'brand',
      success: 'success',
      failed: 'error',
      canceled: 'idle',
    }

    function statusKey(status) {
      if (status === 'queued') return 'statusQueued'
      if (status === 'fetching') return 'statusFetching'
      if (status === 'building') return 'statusBuilding'
      if (status === 'uploading') return 'statusUploading'
      if (status === 'success') return 'statusSuccess'
      if (status === 'failed') return 'statusFailed'
      if (status === 'canceled') return 'statusCanceled'
      return 'unknown'
    }

    const PLATFORM_LABELS = {
      Android: 'Android',
      iOS: 'iOS',
      StandaloneWindows64: 'Windows',
      WebGL: 'WebGL',
    }

    const CATEGORY_KEYS = {
      compile: 'catCompile',
      import: 'catImport',
      signing: 'catSigning',
      license: 'catLicense',
      disk: 'catDisk',
      upload: 'catUpload',
      timeout: 'catTimeout',
      unknown: 'catUnknown',
    }

    const CATEGORY_HINTS = {
      compile: 'compileHint',
      import: 'importHint',
      signing: 'signingHint',
      license: 'licenseHint',
      disk: 'diskHint',
      upload: 'uploadHint',
      timeout: 'timeoutHint',
      unknown: 'unknownHint',
    }

    function isActiveStatus(status) {
      return status === 'queued' || status === 'fetching' || status === 'building' || status === 'uploading'
    }

    /* ------------------------------------------------------------------ */
    /* Icons                                                               */
    /* ------------------------------------------------------------------ */

    function svg(paths, options = {}) {
      return function Icon({ size = 16, className }) {
        return h('svg', {
          viewBox: '0 0 24 24', width: size, height: size, className,
          fill: 'none', stroke: 'currentColor', strokeWidth: options.width ?? 1.7,
          strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
        }, paths.map((d, index) => (typeof d === 'string'
          ? h('path', { key: index, d })
          : h('circle', { key: index, cx: d[0], cy: d[1], r: d[2], ...(d[3] ?? {}) }))))
      }
    }

    const IconCube = svg(['M12 2.8 20.4 7.4v9.2L12 21.2 3.6 16.6V7.4L12 2.8Z', 'M3.6 7.4 12 12l8.4-4.6M12 12v9.2'])
    const IconBuild = svg(['M14.5 5.5a3.5 3.5 0 0 0 4.6 4.6L9.4 19.8a2.5 2.5 0 0 1-3.5-3.5L15.6 6', 'M5.5 3.5 8 6 6 8 3.5 5.5 4.5 4.5l1-1Z'])
    const IconSearch = svg([[11, 11, 7], 'm16 16 4.5 4.5'])
    const IconClose = svg(['m6 6 12 12M18 6 6 18'])
    const IconChevronRight = svg(['m9 5 7 7-7 7'])
    const IconChevronDown = svg(['m5 9 7 7 7-7'])
    const IconArrowLeft = svg(['M19 12H5', 'm11 18-6-6 6-6'])
    const IconArrowDown = svg(['M12 4v16', 'm6 14 6 6 6-6'])
    const IconDownload = svg(['M12 3v12', 'm7 10 5 5 5-5', 'M4 19h16'])
    const IconRefresh = svg(['M20 11a8 8 0 1 0-2.4 6.3', 'M20 4v7h-7'])
    const IconPlay = svg(['M8 5.5 18 12 8 18.5v-13Z'])
    const IconPause = svg(['M9 5v14M15 5v14'])
    const IconTrash = svg(['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6M14 11v6'])
    const IconEdit = svg(['M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z', 'm14.5 6.5 3 3'])
    const IconCopy = svg(['M9 9h10v10H9z', 'M15 5H5v10'])
    const IconSettings = svg([[12, 12, 3], 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.2a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.6 1Z'])
    const IconCheck = svg(['m4 12.5 5 5L20 6.5'])
    const IconWarning = svg(['M12 3.5 21 19.5H3L12 3.5Z', 'M12 9.5v5', 'M12 17.2v.1'])
    const IconClock = svg([[12, 12, 8.5], 'M12 7v5l3.2 2'])
    const IconCalendar = svg(['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4M16 3v4'])
    const IconDisk = svg(['M4 6h16v12H4z', 'M7 10h10M7 14h4'])
    const IconMachine = svg(['M4 5h16v10H4z', 'M9 19h6M12 15v4', 'M8 9h.01M11 9h.01'])
    const IconList = svg(['M8 6h12M8 12h12M8 18h12', 'M4 6h.01M4 12h.01M4 18h.01'])
    const IconQr = svg(['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z'])
    const IconEye = svg(['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z', [12, 12, 3]])
    const IconDot = svg([[12, 12, 4]], { width: 0 })
    const IconCloud = svg(['M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 9.5 3.5 3.5 0 0 1 17.5 18H7Z'])
    const IconFolder = svg(['M3.5 6.5h6l2 2.5h9v9h-17z'])
    const IconUser = svg([[12, 8.5, 3.5], 'M5 20a7 7 0 0 1 14 0'])
    const IconExternal = svg(['M14 4h6v6', 'M20 4 10 14', 'M19 14v5H5V5h5'])

    /* ------------------------------------------------------------------ */
    /* Primitives                                                          */
    /* ------------------------------------------------------------------ */

    function Button({ tone, size, icon, children, title, ...rest }) {
      return h('button', {
        type: 'button',
        className: cx('uci-btn', tone === 'primary' && 'uci-btn-primary', tone === 'ghost' && 'uci-btn-ghost', tone === 'danger' && 'uci-btn-danger', size === 'sm' && 'uci-btn-sm', size === 'icon' && 'uci-btn-icon'),
        title: title ?? (typeof children === 'string' ? children : undefined),
        ...rest,
      }, icon ?? null, children)
    }

    function Pill({ tone, children, title }) {
      return h('span', { className: 'uci-pill', 'data-tone': tone ?? 'idle', title }, children)
    }

    function StatusPill({ t, status }) {
      const tone = STATUS_TONES[status] ?? 'idle'
      return h(Pill, { tone: tone === 'idle' ? 'idle' : tone, title: status }, h('span', { className: 'uci-build-dot', 'data-tone': tone, style: { width: 6, height: 6, boxShadow: 'none' } }), t(statusKey(status)))
    }

    function PlatformPill({ platform }) {
      return h(Pill, { tone: 'idle' }, PLATFORM_LABELS[platform] ?? platform)
    }

    function EnvPill({ t, env }) {
      return h(Pill, { tone: env === 'prod' ? 'warn' : 'idle' }, env === 'prod' ? t('envProd') : t('envTest'))
    }

    function TriggerText({ t, build }) {
      const kind = build.trigger?.kind
      const label = kind === 'schedule' ? t('triggerSchedule') : kind === 'rerun' ? t('triggerRerun') : kind === 'demo' ? t('triggerDemo') : t('triggerManual')
      return h('span', null, `${label} · ${build.trigger?.by ?? '—'}`)
    }

    function Field({ label, hint, children, htmlFor }) {
      return h('label', { className: 'uci-field', htmlFor },
        label !== undefined ? h('span', { className: 'uci-label' }, label) : null,
        children,
        hint !== undefined ? h('span', { className: 'uci-help' }, hint) : null,
      )
    }

    function Input(props) {
      return h('input', { className: 'uci-input', ...props })
    }

    function Textarea(props) {
      return h('textarea', { className: 'uci-textarea', ...props })
    }

    function Select({ options, ...rest }) {
      return h('select', { className: 'uci-select', ...rest },
        options.map(option => h('option', { key: option.value, value: option.value }, option.label)))
    }

    function Switch({ checked, onChange, label, id, disabled }) {
      return h('button', {
        type: 'button',
        id,
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        'aria-disabled': disabled ? 'true' : undefined,
        className: 'uci-switch',
        disabled,
        onClick: () => onChange(!checked),
      })
    }

    function SwitchRow({ checked, onChange, title, hint, children, disabled }) {
      return h('div', { className: 'uci-switch-row' },
        h('div', { style: { minWidth: 0 } },
          h('div', { style: { fontSize: 13, fontWeight: 560 } }, title),
          hint !== undefined ? h('div', { className: 'uci-help', style: { marginTop: 2 } }, hint) : null,
          children ?? null,
        ),
        h(Switch, { checked, onChange, label: typeof title === 'string' ? title : 'toggle', disabled }),
      )
    }

    /**
     * Mount-only dialog behaviour: Escape to close, and the caret in the first
     * field exactly once.
     *
     * The effect deliberately has no dependencies. Every call site passes a
     * fresh arrow as onClose, so depending on it re-ran this effect on every
     * parent render -- and the page re-renders once a second to keep relative
     * timestamps true. Each re-run called focus() again and yanked focus out of
     * the field the user had just clicked, once per second, which made the
     * profile form impossible to fill in. The latest onClose is kept in a ref
     * instead, so the handler never goes stale.
     */
    function useDialogFocus(ref, onClose) {
      const closeRef = useRef(onClose)
      useEffect(() => { closeRef.current = onClose })
      useEffect(() => {
        const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); closeRef.current() } }
        document.addEventListener('keydown', onKey, true)
        const node = ref.current
        if (node !== null && !node.contains(document.activeElement)) {
          const first = node.querySelector('input, select, textarea') ?? node.querySelector('button')
          first?.focus?.()
        }
        return () => document.removeEventListener('keydown', onKey, true)
      }, [])
    }

    function Modal({ title, subtitle, onClose, children, footer, wide }) {
      const ref = useRef(null)
      useDialogFocus(ref, onClose)
      return h('div', { className: 'uci-modal-scrim', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'uci-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, ref, style: wide ? { width: 'min(760px, 100%)' } : undefined },
          h('div', { className: 'uci-modal-head' },
            h('div', null,
              h('h2', { className: 'uci-h2', style: { fontSize: 16 } }, title),
              subtitle !== undefined ? h('p', { className: 'uci-help', style: { marginTop: 3 } }, subtitle) : null,
            ),
            h('button', { className: 'uci-close', type: 'button', onClick: onClose, 'aria-label': 'close' }, h(IconClose, { size: 16 })),
          ),
          h('div', { className: 'uci-modal-body' }, children),
          footer !== undefined ? h('div', { className: 'uci-modal-foot' }, footer) : null,
        ),
      )
    }

    function Drawer({ title, subtitle, onClose, children, footer }) {
      const ref = useRef(null)
      useDialogFocus(ref, onClose)
      return h('div', { className: 'uci-drawer-scrim', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'uci-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, ref },
          h('div', { className: 'uci-drawer-head' },
            h('div', null,
              h('h2', { className: 'uci-h2', style: { fontSize: 16 } }, title),
              subtitle !== undefined ? h('p', { className: 'uci-help', style: { marginTop: 3 } }, subtitle) : null,
            ),
            h('button', { className: 'uci-close', type: 'button', onClick: onClose, 'aria-label': 'close' }, h(IconClose, { size: 16 })),
          ),
          h('div', { className: 'uci-drawer-body' }, children),
          footer !== undefined ? h('div', { className: 'uci-drawer-foot' }, footer) : null,
        ),
      )
    }

    function Empty({ children }) {
      return h('div', { className: 'uci-empty' }, children)
    }

    function Card({ title, extra, children, className, style }) {
      return h('section', { className: cx('uci-card', className), style },
        title !== undefined || extra !== undefined
          ? h('div', { className: 'uci-card-head' },
            title !== undefined ? h('h2', { className: 'uci-card-title' }, title) : h('span', null),
            extra ?? null,
          )
          : null,
        children,
      )
    }

    function Spark({ builds }) {
      return h('span', { className: 'uci-spark', 'aria-hidden': true },
        builds.map(build => h('i', { key: build.id, 'data-tone': STATUS_TONES[build.status] ?? 'idle', title: build.status })))
    }

    /* ------------------------------------------------------------------ */
    /* Live data                                                           */
    /* ------------------------------------------------------------------ */

    function mergeLines(existing, incoming) {
      if (!Array.isArray(incoming) || incoming.length === 0) return existing
      if (existing.length === 0) return incoming
      const last = existing[existing.length - 1].seq
      if (incoming[0].seq > last) return [...existing, ...incoming]
      const map = new Map()
      for (const line of existing) map.set(line.seq, line)
      for (const line of incoming) map.set(line.seq, line)
      return [...map.values()].sort((left, right) => left.seq - right.seq)
    }

    /** The page's single live store: snapshot, WebSocket, and subscriptions. */
    function useCiStore() {
      const [state, setState] = useState(null)
      const [failure, setFailure] = useState(null)
      const [connection, setConnection] = useState('connecting')
      const [now, setNow] = useState(Date.now())
      const socketRef = useRef(null)
      const listenersRef = useRef(new Map())
      const reloadTimerRef = useRef(null)
      const reloadRef = useRef(() => {})
      const mountedRef = useRef(true)
      const pendingReloadRef = useRef(false)

      useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
      }, [])

      const applyBuild = useCallback(build => {
        setState(current => {
          if (current === null || build === null || typeof build !== 'object') return current
          const builds = current.builds.slice()
          const index = builds.findIndex(candidate => candidate.id === build.id)
          if (index >= 0) builds[index] = build
          else builds.unshift(build)
          return { ...current, builds: builds.slice(0, 90) }
        })
      }, [])

      const load = useCallback(async () => {
        try {
          const value = await api('state')
          if (!mountedRef.current) return
          setState(value)
          setFailure(null)
        } catch (error) {
          if (!mountedRef.current) return
          setFailure({ code: error?.code, message: error instanceof Error ? error.message : String(error) })
        }
      }, [])

      const scheduleReload = useCallback(() => {
        if (reloadTimerRef.current !== null) return
        reloadTimerRef.current = setTimeout(() => {
          reloadTimerRef.current = null
          void load()
        }, 320)
      }, [load])
      reloadRef.current = load

      useEffect(() => { void load() }, [load])

      // Clock for relative times and durations, once a second.
      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
      }, [])

      // WebSocket with backoff. Reconnect covers a Host restart; the snapshot
      // is reloaded after every reconnect so nothing is missed while away.
      useEffect(() => {
        let closed = false
        let socket = null
        let retry = 0
        let retryTimer = null

        const connect = () => {
          if (closed) return
          setConnection(retry === 0 ? 'connecting' : 'reconnecting')
          try {
            socket = new WebSocket(wsUrl())
          } catch {
            retryTimer = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++))
            return
          }
          socketRef.current = socket
          socket.onopen = () => {
            if (closed) return
            retry = 0
            setConnection('open')
            void reloadRef.current()
            for (const [buildId, set] of listenersRef.current) {
              for (const listener of set) {
                try { listener({ type: 'subscribed' }) } catch {}
                socket?.send?.(JSON.stringify({ op: 'subscribe', buildId, after: 0 }))
              }
            }
          }
          socket.onmessage = event => {
            let message
            try {
              message = JSON.parse(event.data)
            } catch {
              return
            }
            if (message === null || typeof message !== 'object') return
            if (message.type === 'build') applyBuild(message.build)
            else if (message.type === 'machines') {
              setState(current => current === null ? current : { ...current, machines: message.machines })
            } else if (message.type === 'invalidate') scheduleReload()
            const buildId = message.buildId
            if (typeof buildId === 'string') {
              const set = listenersRef.current.get(buildId)
              if (set !== undefined) for (const listener of [...set]) { try { listener(message) } catch {} }
            }
          }
          socket.onerror = () => { try { socket?.close() } catch {} }
          socket.onclose = () => {
            socketRef.current = null
            if (closed) return
            setConnection('closed')
            const delay = Math.min(8000, 600 * 2 ** retry++)
            retryTimer = setTimeout(connect, delay)
          }
        }

        connect()
        return () => {
          closed = true
          if (retryTimer !== null) clearTimeout(retryTimer)
          try { socket?.close() } catch {}
          socketRef.current = null
        }
      }, [applyBuild, scheduleReload])

      const subscribeBuild = useCallback((buildId, listener) => {
        if (!listenersRef.current.has(buildId)) listenersRef.current.set(buildId, new Set())
        const set = listenersRef.current.get(buildId)
        const first = set.size === 0
        set.add(listener)
        if (first) {
          const socket = socketRef.current
          if (socket !== null && socket.readyState === 1) {
            socket.send(JSON.stringify({ op: 'subscribe', buildId, after: 0 }))
          }
        }
        return () => {
          set.delete(listener)
          if (set.size === 0) {
            listenersRef.current.delete(buildId)
            const socket = socketRef.current
            if (socket !== null && socket.readyState === 1) socket.send(JSON.stringify({ op: 'unsubscribe', buildId }))
          }
        }
      }, [])

      const updateState = useCallback(updater => { setState(current => current === null ? current : updater(current)) }, [])

      return { state, failure, connection, now, load, subscribeBuild, updateState }
    }

    /**
     * Fetch one build's detail once, then overlay live log increments.
     * @param {object} ci - the page store, passed explicitly: the panel is a
     *   root main panel with its own store, and there is no provider between
     *   the pages and this hook.
     * @param {string} buildId - build to follow.
     */
    function useBuildDetail(ci, buildId) {
      const subscribeBuild = ci.subscribeBuild
      const [detail, setDetail] = useState(null)
      const [failure, setFailure] = useState(null)
      const [logs, setLogs] = useState([])

      const fetchDetail = useCallback(async () => {
        try {
          const value = await api(`builds/${encodeURIComponent(buildId)}`)
          setDetail(value)
          setLogs(current => mergeLines(current, value.logs ?? []))
          setFailure(null)
        } catch (error) {
          setFailure({ code: error?.code, message: error instanceof Error ? error.message : String(error) })
        }
      }, [buildId])

      useEffect(() => {
        setDetail(null)
        setLogs([])
        setFailure(null)
        void fetchDetail()
        const unsubscribe = subscribeBuild(buildId, message => {
          if (message.type === 'logs') {
            setLogs(current => mergeLines(current, message.lines ?? []))
          } else if (message.type === 'build') {
            setDetail(current => current === null ? current : { ...current, status: message.build.status, progress: message.build.progress })
          } else if (message.type === 'done') {
            void fetchDetail()
          }
        })
        return unsubscribe
      }, [buildId, subscribeBuild, fetchDetail])

      return { detail, logs, failure }
    }

    /* ------------------------------------------------------------------ */
    /* Route                                                               */
    /* ------------------------------------------------------------------ */

    const TABS = ['builds', 'projects', 'schedules', 'machines']

    function parseHash() {
      const hash = typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, '')
      const parts = hash.split('/').filter(Boolean)
      if (parts[0] !== 'unity-ci') return { tab: 'builds', buildId: null }
      if (parts[1] === 'build' && parts[2]) return { tab: 'builds', buildId: parts[2] }
      if (parts[1] && TABS.includes(parts[1])) return { tab: parts[1], buildId: null }
      return { tab: 'builds', buildId: null }
    }

    function hashFor(tab, buildId) {
      if (buildId) return `#unity-ci/build/${buildId}`
      return tab === 'builds' ? '#unity-ci' : `#unity-ci/${tab}`
    }

    /* ------------------------------------------------------------------ */
    /* Actions                                                             */
    /* ------------------------------------------------------------------ */

    function useActions(t, ci, notify) {
      const fail = useCallback((error) => {
        const code = error?.code
        if (code === 'confirm-required') notify(t('prodConfirmBody'), 'warn')
        else if (code === 'unauthenticated') notify(t('authExpired'), 'error')
        else if (code === 'admin-required') notify(t('adminOnly'), 'error')
        else if (code === 'profile-has-active-build') notify(t('profileHasActiveBuild'), 'error')
        else if (code === 'project-has-profiles') notify(t('projectHasProfiles'), 'error')
        else notify(`${t('requestFailed')} ${error instanceof Error ? error.message : ''}`.trim(), 'error')
        return null
      }, [notify, t])

      const run = useCallback(async (promise, successText, tone = 'success') => {
        try {
          const value = await promise
          if (successText !== undefined && successText !== null) notify(successText, tone)
          return value
        } catch (error) {
          return fail(error)
        }
      }, [fail, notify])

      const queueBuild = useCallback(async payload => {
        const value = await run(api('builds', { method: 'POST', body: payload }), t('buildQueued'))
        if (value?.warning) notify(t('duplicateWarning', { n: value.warning.buildNumber }), 'warn')
        if (value) void ci.load()
        return value
      }, [ci, notify, run, t])

      const rerunBuild = useCallback(async (build, confirm = false) => {
        const value = await run(api(`builds/${encodeURIComponent(build.id)}/rerun`, { method: 'POST', body: { confirm } }), t('buildQueued'))
        if (value?.warning) notify(t('duplicateWarning', { n: value.warning.buildNumber }), 'warn')
        if (value) void ci.load()
        return value
      }, [ci, notify, run, t])

      const cancelBuild = useCallback(async id => {
        const value = await run(api(`builds/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} }), t('deleted'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const saveProject = useCallback(async (project, id) => {
        const value = await run(api(id ? `projects/${encodeURIComponent(id)}` : 'projects', { method: id ? 'PUT' : 'POST', body: project }), t('saved'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const deleteProject = useCallback(async id => {
        const value = await run(api(`projects/${encodeURIComponent(id)}`, { method: 'DELETE' }), t('deleted'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const saveProfile = useCallback(async (profile, id) => {
        const value = await run(api(id ? `profiles/${encodeURIComponent(id)}` : 'profiles', { method: id ? 'PUT' : 'POST', body: profile }), t('saved'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const duplicateProfile = useCallback(async id => {
        const value = await run(api(`profiles/${encodeURIComponent(id)}/duplicate`, { method: 'POST', body: {} }), t('duplicateProfile'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const deleteProfile = useCallback(async id => {
        const value = await run(api(`profiles/${encodeURIComponent(id)}`, { method: 'DELETE' }), t('deleted'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const saveSchedule = useCallback(async (schedule, id) => {
        const value = await run(api(id ? `schedules/${encodeURIComponent(id)}` : 'schedules', { method: id ? 'PUT' : 'POST', body: schedule }))
        if (value) { notify(t('saved'), 'success'); void ci.load() }
        return value
      }, [ci, notify, run, t])

      const deleteSchedule = useCallback(async id => {
        const value = await run(api(`schedules/${encodeURIComponent(id)}`, { method: 'DELETE' }), t('deleted'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const runSchedule = useCallback(async id => {
        const value = await run(api(`schedules/${encodeURIComponent(id)}/run`, { method: 'POST', body: {} }), t('buildQueued'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const toggleSchedule = useCallback(async (schedule, enabled) => {
        const value = await run(api(`schedules/${encodeURIComponent(schedule.id)}`, { method: 'PUT', body: { enabled } }))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      const clearCache = useCallback(async machine => {
        const value = await run(api(`machines/${encodeURIComponent(machine.id)}/clear-cache`, { method: 'POST', body: {} }))
        if (value) {
          notify(t('cacheCleared', { n: Number(value.freedGB).toFixed(1) }), 'success')
          void ci.load()
        }
        return value
      }, [ci, notify, run, t])

      const saveSettings = useCallback(async patch => {
        const value = await run(api('settings', { method: 'POST', body: patch }), t('saved'))
        if (value) {
          ci.updateState(current => ({ ...current, user: value.user, settings: value.settings }))
          void ci.load()
        }
        return value
      }, [ci, run, t])

      const resendNotification = useCallback(async id => {
        const value = await run(api(`notifications/${encodeURIComponent(id)}/resend`, { method: 'POST', body: {} }), t('saved'))
        if (value) void ci.load()
        return value
      }, [ci, run, t])

      return { queueBuild, rerunBuild, cancelBuild, saveProject, deleteProject, saveProfile, duplicateProfile, deleteProfile, saveSchedule, deleteSchedule, runSchedule, toggleSchedule, clearCache, saveSettings, resendNotification }
    }

    /* ------------------------------------------------------------------ */
    /* Builds                                                              */
    /* ------------------------------------------------------------------ */

    function QuickBuild({ t, ci, actions, onParams }) {
      const [open, setOpen] = useState(false)
      const wrapRef = useRef(null)
      useEffect(() => {
        if (!open) return
        const onDown = event => { if (!wrapRef.current?.contains(event.target)) setOpen(false) }
        const onKey = event => { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])
      const projects = ci.state?.projects ?? []
      const profiles = ci.state?.profiles ?? []
      return h('div', { className: 'uci-quick', ref: wrapRef },
        h(Button, { tone: 'primary', onClick: () => setOpen(value => !value), 'aria-expanded': open ? 'true' : 'false' }, h(IconBuild, { size: 15 }), t('quickBuild'), h(IconChevronDown, { size: 14 })),
        open
          ? h('div', { className: 'uci-menu', role: 'menu' },
            h('div', { className: 'uci-menu-group', style: { paddingTop: 2 } }, t('quickBuildHint')),
            projects.map(project => h('div', { key: project.id },
              h('div', { className: 'uci-menu-group' }, project.name),
              profiles.filter(profile => profile.projectId === project.id).map(profile => h('div', { key: profile.id, className: 'uci-menu-item', role: 'menuitem', style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto auto', gap: 6 } },
                h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, profile.name),
                h('span', { className: 'uci-small uci-muted' }, PLATFORM_LABELS[profile.platform] ?? profile.platform),
                h('button', {
                  type: 'button', className: 'uci-btn uci-btn-sm', title: t('buildParams'),
                  onClick: event => { event.stopPropagation(); setOpen(false); onParams(profile) },
                }, h(IconSettings, { size: 13 })),
                h('button', {
                  type: 'button', className: 'uci-btn uci-btn-sm uci-btn-primary',
                  onClick: event => { event.stopPropagation(); setOpen(false); void actions.queueBuild({ profileId: profile.id }) },
                }, t('build')),
              )),
            )),
            projects.length === 0 ? h('div', { className: 'uci-menu-group' }, t('noProject')) : null,
          )
          : null,
      )
    }

    function BuildRow({ t, now, build, onOpen, onCancel, onRerun }) {
      const active = isActiveStatus(build.status)
      const keyHandler = event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(build) }
      }
      return h('div', {
        className: 'uci-build', role: 'button', tabIndex: 0, 'data-build-id': build.id,
        onClick: () => onOpen(build), onKeyDown: keyHandler,
        'aria-label': `${build.profileName} #${String(build.number)}`,
      },
        h('span', { className: 'uci-build-dot', 'data-tone': STATUS_TONES[build.status] ?? 'idle', 'data-pulse': active ? 'true' : undefined, 'aria-hidden': true }),
        h('div', { className: 'uci-build-main' },
          h('div', { className: 'uci-build-title' },
            h('span', { className: 'uci-build-name' }, build.profileName),
            h('span', { className: 'uci-small uci-muted' }, `#${String(build.number)}`),
            h(StatusPill, { t, status: build.status }),
            h(PlatformPill, { platform: build.platform }),
            h(EnvPill, { t, env: build.env }),
            build.trigger?.kind === 'demo' ? h(Pill, { tone: 'brand' }, t('triggerDemo')) : null,
          ),
          h('div', { className: 'uci-build-meta' },
            h('span', null, build.projectName),
            h('span', null, build.branch),
            h('span', { className: 'uci-mono' }, build.commit),
            h('span', null, build.version),
            h(TriggerText, { t, build }),
            h('span', null, duration(t, active ? (build.startedAt ? now - build.startedAt : 0) : build.durationMs)),
            active ? h('span', { className: 'uci-mono' }, `${String(build.progress)}%`) : null,
          ),
        ),
        h('div', { className: 'uci-build-side' },
          active ? h('div', null, t(statusKey(build.status))) : h('div', null, relTime(t, build.createdAt)),
          h('div', { className: 'uci-small', style: { marginTop: 2 } }, build.machineName ?? (build.status === 'queued' ? t('queuedNote') : '—')),
        ),
        h('div', { className: 'uci-build-actions', onClick: event => event.stopPropagation() },
          build.status === 'success' && build.artifact && !build.artifact.pruned && build.artifact.downloadPath
            ? h('a', {
              className: 'uci-btn uci-btn-sm',
              title: t('download'),
              href: new URL(build.artifact.downloadPath, document.baseURI).href,
              download: build.artifact.name,
              onClick: event => event.stopPropagation(),
            }, h(IconDownload, { size: 14 }))
            : null,
          h('button', { type: 'button', className: 'uci-btn uci-btn-sm', title: t('logLink'), onClick: () => onOpen(build) }, h(IconList, { size: 14 })),
          !active
            ? h('button', { type: 'button', className: 'uci-btn uci-btn-sm', title: t('rerun'), onClick: () => onRerun(build) }, h(IconRefresh, { size: 14 }))
            : h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-danger', title: t('cancelBuild'), onClick: () => onCancel(build) }, h(IconClose, { size: 14 })),
        ),
        build.tail !== undefined && build.tail !== ''
          ? h('div', { className: 'uci-build-tail', 'aria-hidden': true }, build.tail)
          : build.status === 'failed' && build.failure
            ? h('div', { className: 'uci-build-tail', 'aria-hidden': true, style: { color: 'var(--dsw-alias-state-error-primary)' } }, build.failure.firstLine)
            : null,
      )
    }

    function BuildsPage({ t, ci, actions, onOpen, onOpenParams, onCancel, onRerun }) {
      const { state, now } = ci
      const [status, setStatus] = useState('all')
      const [projectId, setProjectId] = useState('all')
      const [profileId, setProfileId] = useState('all')
      const [query, setQuery] = useState('')

      const projects = state?.projects ?? []
      const profiles = state?.profiles ?? []
      const builds = state?.builds ?? []

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        return builds.filter(build => {
          if (status === 'active' && !isActiveStatus(build.status)) return false
          if (status === 'success' && build.status !== 'success') return false
          if (status === 'failed' && build.status !== 'failed') return false
          if (status === 'canceled' && build.status !== 'canceled') return false
          if (projectId !== 'all' && build.projectId !== projectId) return false
          if (profileId !== 'all' && build.profileId !== profileId) return false
          if (needle !== '') {
            const haystack = `${build.profileName} ${build.projectName} ${build.commit} ${build.commitSubject ?? ''} ${build.version} ${build.branch} ${build.trigger?.by ?? ''} #${String(build.number)}`.toLowerCase()
            if (!haystack.includes(needle)) return false
          }
          return true
        })
      }, [builds, status, projectId, profileId, query])

      const stats = state?.stats
      const failedBuilds = builds.filter(build => build.status === 'failed')

      const statusChips = [
        { id: 'all', label: t('statusAll') },
        { id: 'active', label: t('statusActive') },
        { id: 'success', label: t('statusSuccess') },
        { id: 'failed', label: t('statusFailed') },
        { id: 'canceled', label: t('statusCanceled') },
      ]

      return h('div', { className: 'uci-content' },
        h('div', { className: 'uci-page-head' },
          h('div', null,
            h('h1', { className: 'uci-h1' }, t('buildsTitle')),
            h('p', { className: 'uci-sub' }, t('buildsSubtitle')),
          ),
          h('div', { className: 'uci-head-actions' },
            h(QuickBuild, { t, ci, actions, onParams: onOpenParams }),
          ),
        ),

        h('div', { className: 'uci-stats' },
          h('div', { className: 'uci-stat' },
            h('div', { className: 'uci-stat-value' }, stats ? String(stats.todayBuilds) : '—'),
            h('div', { className: 'uci-stat-label' }, t('statToday')),
          ),
          h('div', { className: 'uci-stat' },
            h('div', { className: 'uci-stat-value' }, stats?.successRate === null || stats === undefined ? '—' : `${String(stats.successRate)}%`),
            h('div', { className: 'uci-stat-label' }, t('statSuccess')),
          ),
          h('div', { className: 'uci-stat' },
            h('div', { className: 'uci-stat-value' }, stats ? duration(t, stats.averageDurationMs) : '—'),
            h('div', { className: 'uci-stat-label' }, t('statAverage')),
          ),
          h('div', { className: 'uci-stat' },
            h('div', { className: 'uci-stat-value' }, stats ? String(stats.activeCount) : '—'),
            h('div', { className: 'uci-stat-label' }, t('statActive')),
            h('div', { className: 'uci-stat-extra' },
              stats && stats.queuedCount > 0 ? h(Pill, { tone: 'warn' }, `${t('statusQueued')} ${String(stats.queuedCount)}`) : null,
              stats && stats.failureTop?.length > 0
                ? stats.failureTop.map(item => h(Pill, { key: item.category, tone: 'error' }, `${t(CATEGORY_KEYS[item.category] ?? 'catUnknown')} ${String(item.count)}`))
                : h('span', { className: 'uci-small' }, t('noFailure')),
            ),
          ),
        ),

        h('div', { className: 'uci-filters' },
          h('div', { className: 'uci-chips', role: 'tablist', 'aria-label': t('statusAll') },
            statusChips.map(item => h('button', {
              key: item.id, type: 'button', role: 'tab', className: 'uci-chip',
              'data-active': status === item.id ? 'true' : 'false',
              'aria-selected': status === item.id ? 'true' : 'false',
              onClick: () => setStatus(item.id),
            }, item.label)),
          ),
          profiles.length > 0
            ? h(Select, {
              value: projectId, 'aria-label': t('filterProject'),
              onChange: event => { setProjectId(event.target.value); setProfileId('all') },
              options: [{ value: 'all', label: `${t('filterProject')}：${t('all')}` }, ...projects.map(project => ({ value: project.id, label: project.name }))],
              style: { height: 30 },
            })
            : null,
          profiles.length > 0
            ? h(Select, {
              value: profileId, 'aria-label': t('filterProfile'),
              onChange: event => setProfileId(event.target.value),
              options: [
                { value: 'all', label: `${t('filterProfile')}：${t('all')}` },
                ...profiles.filter(profile => projectId === 'all' || profile.projectId === projectId).map(profile => ({ value: profile.id, label: profile.name })),
              ],
              style: { height: 30 },
            })
            : null,
          h('span', { className: 'uci-search' },
            h(IconSearch, { size: 14 }),
            h('input', {
              className: 'uci-input', type: 'search', value: query, placeholder: t('searchBuilds'),
              'aria-label': t('searchBuilds'),
              onChange: event => setQuery(event.target.value),
            }),
          ),
          h('span', { className: 'uci-spacer' }),
          h('span', { className: 'uci-small uci-muted' }, `${String(filtered.length)} / ${String(builds.length)}`),
        ),

        builds.length === 0
          ? h(Empty, null, t('emptyBuilds'))
          : filtered.length === 0
            ? h(Empty, null, t('noMatchBuilds'))
            : h('div', { className: 'uci-builds' },
              filtered.map(build => h(BuildRow, {
                key: build.id, t, now, build,
                onOpen, onCancel, onRerun,
              })),
            ),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Build detail                                                        */
    /* ------------------------------------------------------------------ */

    function matchesFor(lines, query, regexMode) {
      if (query === '') return []
      let pattern = null
      if (regexMode) {
        try {
          pattern = new RegExp(query, 'gi')
        } catch {
          return []
        }
      }
      const indexes = []
      lines.forEach((line, index) => {
        if (pattern !== null) {
          pattern.lastIndex = 0
          if (pattern.test(line.text)) indexes.push(index)
        } else if (line.text.toLowerCase().includes(query.toLowerCase())) {
          indexes.push(index)
        }
      })
      return indexes
    }

    function highlight(text, query, regexMode) {
      if (query === '') return text
      if (regexMode) {
        let pattern
        try {
          pattern = new RegExp(query, 'gi')
        } catch {
          return text
        }
        const parts = []
        let last = 0
        let match
        let guard = 0
        while ((match = pattern.exec(text)) !== null && guard < 200) {
          guard += 1
          if (match[0] === '') { pattern.lastIndex += 1; continue }
          if (match.index > last) parts.push(text.slice(last, match.index))
          parts.push(h('mark', { key: `m${String(guard)}` }, match[0]))
          last = match.index + match[0].length
        }
        if (parts.length === 0) return text
        if (last < text.length) parts.push(text.slice(last))
        return parts
      }
      const lower = text.toLowerCase()
      const needle = query.toLowerCase()
      const parts = []
      let index = 0
      let guard = 0
      while (index < text.length && guard < 200) {
        const found = lower.indexOf(needle, index)
        if (found < 0) break
        guard += 1
        if (found > index) parts.push(text.slice(index, found))
        parts.push(h('mark', { key: `m${String(guard)}` }, text.slice(found, found + needle.length)))
        index = found + needle.length
      }
      if (parts.length === 0) return text
      if (index < text.length) parts.push(text.slice(index))
      return parts
    }

    function LogPanel({ t, lines, status, failure, jumpToken, onJumpHandled }) {
      const viewRef = useRef(null)
      const [query, setQuery] = useState('')
      const [regexMode, setRegexMode] = useState(false)
      const [follow, setFollow] = useState(true)
      const [cursor, setCursor] = useState(0)
      const jumpedRef = useRef(false)
      const handledRef = useRef(onJumpHandled)
      handledRef.current = onJumpHandled

      const indexes = useMemo(() => matchesFor(lines, query, regexMode), [lines, query, regexMode])
      const indexSet = useMemo(() => new Set(indexes), [indexes])
      const matchCount = indexes.length
      const currentMatch = matchCount === 0 ? -1 : Math.min(cursor, matchCount - 1)
      const currentSeq = currentMatch >= 0 ? lines[indexes[currentMatch]]?.seq : null
      const errorSeq = status === 'failed' && failure && typeof failure.lineIndex === 'number'
        ? lines[failure.lineIndex]?.seq ?? null
        : null

      const scrollToBottom = useCallback((behavior = 'auto') => {
        const view = viewRef.current
        if (view === null) return
        view.scrollTo({ top: view.scrollHeight, behavior })
      }, [])

      const scrollToSeq = useCallback((seq, block = 'center') => {
        const view = viewRef.current
        if (view === null || seq === null || seq === undefined) return
        const element = view.querySelector(`[data-seq="${String(seq)}"]`)
        if (element === null) return
        element.scrollIntoView({ block, behavior: 'smooth' })
      }, [])

      // Follow the tail while the user has not scrolled up.
      useEffect(() => {
        if (!follow) return
        const frame = requestAnimationFrame(() => scrollToBottom('auto'))
        return () => cancelAnimationFrame(frame)
      }, [lines.length, follow, scrollToBottom])

      // Auto-jump to the first error once the log has loaded.
      useEffect(() => {
        if (jumpedRef.current || status !== 'failed' || errorSeq === null || lines.length === 0) return
        const timer = setTimeout(() => {
          jumpedRef.current = true
          setFollow(false)
          scrollToSeq(errorSeq, 'center')
        }, 260)
        return () => clearTimeout(timer)
      }, [errorSeq, lines.length, scrollToSeq, status])

      // An explicit "jump to error" from the failure card or toolbar.
      useEffect(() => {
        if (!jumpToken || jumpToken.seq === null || jumpToken.seq === undefined) return
        setFollow(false)
        const timer = setTimeout(() => scrollToSeq(jumpToken.seq, 'center'), 40)
        handledRef.current?.()
        return () => clearTimeout(timer)
      }, [jumpToken, scrollToSeq])

      const onScroll = useCallback(() => {
        const view = viewRef.current
        if (view === null) return
        const nearBottom = view.scrollHeight - view.scrollTop - view.clientHeight < 48
        setFollow(current => (current === nearBottom ? current : nearBottom))
      }, [])

      const step = delta => {
        if (matchCount === 0) return
        const next = (currentMatch + delta + matchCount) % matchCount
        setCursor(next)
        setFollow(false)
        scrollToSeq(lines[indexes[next]]?.seq, 'center')
      }

      return h('section', { className: 'uci-card uci-log-card', 'aria-label': t('tabLog') },
        h('div', { className: 'uci-log-toolbar' },
          h('span', { className: 'uci-search' },
            h(IconSearch, { size: 13 }),
            h('input', {
              className: 'uci-input', type: 'text', value: query,
              placeholder: t('logSearchPlaceholder'),
              'aria-label': t('logSearchPlaceholder'),
              onChange: event => { setQuery(event.target.value); setCursor(0) },
              onKeyDown: event => {
                if (event.key === 'Enter') { event.preventDefault(); step(event.shiftKey ? -1 : 1) }
              },
            }),
          ),
          h('label', { className: 'uci-toggle' },
            h('input', { type: 'checkbox', checked: regexMode, onChange: event => { setRegexMode(event.target.checked); setCursor(0) } }),
            t('regex'),
          ),
          query !== ''
            ? h('span', { className: 'uci-small uci-muted' }, matchCount === 0 ? t('noMatches') : t('matchCount', { n: matchCount }))
            : null,
          query !== ''
            ? h('div', { className: 'uci-row', style: { gap: 2 } },
              h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-icon', title: t('prevMatch'), onClick: () => step(-1), disabled: matchCount === 0 }, '↑'),
              h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-icon', title: t('nextMatch'), onClick: () => step(1), disabled: matchCount === 0 }, '↓'),
            )
            : null,
          h('span', { className: 'uci-spacer' }),
          status === 'failed' && errorSeq !== null
            ? h(Button, { size: 'sm', tone: 'danger', onClick: () => { setFollow(false); scrollToSeq(errorSeq, 'center') } }, h(IconWarning, { size: 13 }), t('jumpToError'))
            : null,
          h('label', { className: 'uci-toggle' },
            h('input', { type: 'checkbox', checked: follow, onChange: event => { setFollow(event.target.checked); if (event.target.checked) scrollToBottom('smooth') } }),
            t('follow'),
          ),
          h(Button, { size: 'sm', onClick: () => { setFollow(true); scrollToBottom('smooth') } }, h(IconArrowDown, { size: 13 }), t('jumpToBottom')),
        ),
        h('div', { className: 'uci-log-view', ref: viewRef, onScroll, tabIndex: 0, role: 'log', 'aria-label': t('tabLog') },
          lines.length === 0
            ? h('div', { className: 'uci-log-empty' }, isActiveStatus(status) ? h('span', null, t('logEmpty')) : t('logEmpty'))
            : h('div', { className: 'uci-log' },
              lines.map((line, index) => {
                const hit = query !== '' && indexSet.has(index)
                return h('div', {
                  key: line.seq,
                  className: 'uci-log-line',
                  'data-seq': line.seq,
                  'data-level': line.level,
                  'data-hit': hit ? 'true' : undefined,
                  'data-error': line.seq === errorSeq ? 'true' : undefined,
                  'data-current': line.seq === currentSeq ? 'true' : undefined,
                },
                  h('span', { className: 'uci-log-seq' }, String(line.seq)),
                  h('span', { className: 'uci-log-text' }, hit ? highlight(line.text, query, regexMode) : line.text),
                )
              }),
            ),
        ),
        h('div', { className: 'uci-log-note' },
          h('span', null, `${String(lines.length)} lines`),
          status === 'failed' && errorSeq !== null ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, `· ${t('failureFirstLine')} #${String(failure.lineIndex + 1)}`) : null,
          h('span', { className: 'uci-spacer' }),
          h('span', null, t('cacheWarmNote')),
        ),
      )
    }

    /** The short hash, linked to the forge when the remote resolves. */
    function CommitLink({ detail, build, className }) {
      const url = detail?.commitUrl
      if (typeof url !== 'string' || url === '') return h('span', { className }, build.commit)
      return h('a', {
        className,
        href: url,
        target: '_blank',
        rel: 'noreferrer noopener',
        title: build.commitSubject ?? build.commit,
        style: { color: 'var(--dsw-alias-brand-primary)', textDecoration: 'none' },
      }, build.commit)
    }

    function ArtifactTab({ t, build, detail }) {
      const artifact = detail?.artifact ?? null
      if (artifact === null || artifact === undefined) {
        return h(Card, { title: t('artifactTitle') },
          build.status === 'failed' || build.status === 'canceled'
            ? h('p', { className: 'uci-help' }, t('artifactEmpty'))
            : h('p', { className: 'uci-help' }, t('artifactEmpty')),
        )
      }
      if (artifact.pruned) {
        return h(Card, { title: t('artifactTitle') }, h('p', { className: 'uci-help' }, t('artifactPruned')))
      }
      const downloadUrl = new URL(artifact.downloadPath ?? `_unity-ci/api/artifacts/${artifact.id}/download`, document.baseURI).href
      // Derive the page address from the document base rather than
      // location.href, which some embedded shells leave incomplete.
      const pageUrl = document.baseURI.replace(/[?#].*$/, '')
      const installUrl = `${pageUrl}#unity-ci/build/${build.id}`
      const qrUrl = new URL(artifact.qrPath ?? `_unity-ci/api/artifacts/${artifact.id}/qr.svg`, document.baseURI)
      // The QR must point at the address this browser used (usually the LAN
      // address), not at the Host's loopback origin.
      qrUrl.searchParams.set('base', pageUrl)
      const delta = artifact.deltaBytes
      return h(Card, { title: t('artifactTitle') },
        h('div', { className: 'uci-artifact' },
          h('div', null,
            h('div', { className: 'uci-meta-grid' },
              h('div', { className: 'uci-meta-item' },
                h('div', { className: 'uci-meta-key' }, t('artifactName')),
                h('div', { className: 'uci-meta-val uci-mono' }, artifact.name),
              ),
              h('div', { className: 'uci-meta-item' },
                h('div', { className: 'uci-meta-key' }, t('artifactSize')),
                h('div', { className: 'uci-meta-val' }, bytes(artifact.sizeBytes)),
              ),
              h('div', { className: 'uci-meta-item' },
                h('div', { className: 'uci-meta-key' }, t('artifactDelta')),
                h('div', { className: cx('uci-meta-val', delta > 0 && 'uci-delta-up', delta < 0 && 'uci-delta-down') },
                  delta === null || delta === undefined ? t('firstArtifact')
                    : delta === 0 ? t('sameSize')
                      : delta > 0 ? t('bigger', { v: bytes(delta) }) : t('smaller', { v: bytes(-delta) }),
                ),
              ),
              h('div', { className: 'uci-meta-item' },
                h('div', { className: 'uci-meta-key' }, t('artifactVersion')),
                h('div', { className: 'uci-meta-val' }, build.version),
              ),
              h('div', { className: 'uci-meta-item' },
                h('div', { className: 'uci-meta-key' }, t('artifactTime')),
                h('div', { className: 'uci-meta-val' }, timeText(artifact.createdAt)),
              ),
            ),
            h('div', { className: 'uci-artifact-actions' },
              h('a', { className: 'uci-btn uci-btn-primary', href: downloadUrl, download: artifact.name }, h(IconDownload, { size: 15 }), t('artifactDownload')),
              h('a', { className: 'uci-btn', href: installUrl }, h(IconExternal, { size: 15 }), t('viewDetail')),
            ),
            h('p', { className: 'uci-help', style: { marginTop: 10, maxWidth: '56ch' } }, t('demoArtifactNote')),
          ),
          h('div', { className: 'uci-qr' },
            h('img', { src: qrUrl, alt: t('artifactQr'), width: 180, height: 180 }),
            h('div', { className: 'uci-qr-caption' }, t('artifactQr'), ' · ', t('scan')),
            h('div', { className: 'uci-qr-caption', style: { opacity: .7 } }, installUrl),
          ),
        ),
      )
    }

    function BuildDetailPage({ t, ci, buildId, actions, onBack, onOpenBuild }) {
      const { state, now } = ci
      const summary = state?.builds?.find(build => build.id === buildId) ?? null
      const { detail, logs, failure: loadFailure } = useBuildDetail(ci, buildId)
      const [tab, setTab] = useState('log')
      const [jumpToken, setJumpToken] = useState(null)
      const build = detail ?? summary

      useEffect(() => { setTab('log') }, [buildId])

      if (build === null) {
        return h('div', { className: 'uci-content' },
          h(Button, { tone: 'ghost', onClick: onBack }, h(IconArrowLeft, { size: 15 }), t('back')),
          loadFailure !== null
            ? h(Empty, null, `${t('loadFailed')} ${failureText(t, loadFailure)}`.trim())
            : h(Empty, null, t('loading')),
        )
      }

      const active = isActiveStatus(build.status)
      const errorSeq = build.failure && typeof build.failure.lineIndex === 'number'
        ? logs[build.failure.lineIndex]?.seq ?? null
        : null
      const durationMs = active ? (build.startedAt ? now - build.startedAt : 0) : build.durationMs

      const openError = () => {
        setTab('log')
        setJumpToken({ seq: errorSeq, at: Date.now() })
      }

      const tabs = [
        { id: 'log', label: t('tabLog') },
        { id: 'artifact', label: t('tabArtifact'), badge: build.artifact && !build.artifact.pruned ? '1' : null },
        { id: 'meta', label: t('tabMeta') },
      ]

      return h('div', { className: 'uci-content' },
        h('div', { className: 'uci-row', style: { marginBottom: 12 } },
          h(Button, { tone: 'ghost', size: 'sm', onClick: onBack }, h(IconArrowLeft, { size: 15 }), t('back')),
          h('span', { className: 'uci-small uci-muted' }, t('detailTitle')),
        ),
        h('div', { className: 'uci-detail' },
          h('div', { className: 'uci-detail-head' },
            h('div', { style: { minWidth: 0, flex: '1 1 420px' } },
              h('h1', { className: 'uci-detail-title' },
                h('span', { className: 'uci-mono', style: { fontSize: 14 } }, `#${String(build.number)}`),
                build.profileName,
                h(StatusPill, { t, status: build.status }),
                h(PlatformPill, { platform: build.platform }),
                h(EnvPill, { t, env: build.env }),
              ),
              h('div', { className: 'uci-detail-meta' },
                h('span', null, build.projectName),
                h('span', null, build.branch),
                h(CommitLink, { detail, build, className: 'uci-mono' }),
                h('span', null, build.version),
                h('span', null, h(IconClock, { size: 12 }), duration(t, durationMs)),
                h('span', null, h(TriggerText, { t, build })),
                h('span', null, h(IconMachine, { size: 12 }), build.machineName ?? '—'),
                active ? h('span', { className: 'uci-mono' }, `${String(build.progress)}%`) : null,
              ),
            ),
            h('div', { className: 'uci-head-actions' },
              build.status === 'success' && build.artifact && !build.artifact.pruned
                ? h('a', {
                  className: 'uci-btn uci-btn-primary',
                  href: new URL(build.artifact.downloadPath ?? `_unity-ci/api/artifacts/${build.artifact.id}/download`, document.baseURI).href,
                  download: build.artifact.name,
                }, h(IconDownload, { size: 15 }), t('download'))
                : null,
              active
                ? h(Button, { tone: 'danger', onClick: () => { void actions.cancelBuild(build.id) } }, h(IconClose, { size: 15 }), t('cancelBuild'))
                : h(Button, { onClick: () => { void actions.rerunBuild(build) } }, h(IconRefresh, { size: 15 }), t('rerun')),
            ),
          ),

          build.status === 'failed' && build.failure
            ? h('div', { className: 'uci-failure' },
              h('div', { className: 'uci-failure-head' },
                h(IconWarning, { size: 15 }),
                t('failureTitle'),
                h(Pill, { tone: 'error' }, t(CATEGORY_KEYS[build.failure.category] ?? 'catUnknown')),
              ),
              h('div', { className: 'uci-failure-line' }, build.failure.firstLine),
              h('div', { className: 'uci-hint' }, t(CATEGORY_HINTS[build.failure.category] ?? 'unknownHint')),
              h('div', { className: 'uci-row' },
                h(Button, { size: 'sm', tone: 'danger', onClick: openError, disabled: errorSeq === null }, h(IconWarning, { size: 13 }), t('jumpToError')),
                errorSeq !== null ? h('span', { className: 'uci-small uci-muted' }, `line ${String(build.failure.lineIndex + 1)}`) : null,
              ),
            )
            : null,

          h('div', { className: 'uci-chips', role: 'tablist' },
            tabs.map(item => h('button', {
              key: item.id, type: 'button', role: 'tab', className: 'uci-chip',
              'data-active': tab === item.id ? 'true' : 'false',
              'aria-selected': tab === item.id ? 'true' : 'false',
              onClick: () => setTab(item.id),
            }, item.label)),
          ),

          tab === 'log'
            ? h(LogPanel, {
              t, lines: logs, status: build.status, failure: build.failure,
              jumpToken, onJumpHandled: () => setJumpToken(null),
            })
            : null,

          tab === 'artifact'
            ? h(ArtifactTab, { t, build, detail: detail ?? build })
            : null,

          tab === 'meta'
            ? h('div', { className: 'uci-grid-2' },
              h(Card, { title: t('metaBuild') },
                h('div', { className: 'uci-meta-grid' },
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, '#'), h('div', { className: 'uci-meta-val uci-mono' }, String(build.number))),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('metaCommit')), h('div', { className: 'uci-meta-val' }, h(CommitLink, { detail, build, className: 'uci-mono' }))),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('profileBranch')), h('div', { className: 'uci-meta-val' }, build.branch)),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('versionLabel')), h('div', { className: 'uci-meta-val' }, build.version)),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('triggerManual')), h('div', { className: 'uci-meta-val' }, h(TriggerText, { t, build }))),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('metaDuration')), h('div', { className: 'uci-meta-val' }, duration(t, durationMs))),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('metaMachine')), h('div', { className: 'uci-meta-val' }, build.machineName ?? '—')),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('metaUnity')), h('div', { className: 'uci-meta-val' }, build.unityVersion)),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('executeMethod')), h('div', { className: 'uci-meta-val uci-mono' }, build.executeMethod)),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('development')), h('div', { className: 'uci-meta-val' }, build.development ? t('devYes') : t('devNo'))),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('noteLabel')), h('div', { className: 'uci-meta-val' }, build.note || '—')),
                  h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('artifactTime')), h('div', { className: 'uci-meta-val' }, timeText(build.finishedAt ?? build.createdAt))),
                ),
              ),
              h('div', { className: 'uci-stack' },
                h(Card, { title: t('metaCache') },
                  build.cache === null || build.cache === undefined
                    ? h('p', { className: 'uci-help' }, '—')
                    : h('div', { className: 'uci-stack', style: { gap: 8 } },
                      h('div', { className: 'uci-row' },
                        h(Pill, { tone: build.cache.hit ? 'success' : 'warn' }, build.cache.hit ? t('cacheHit') : t('cacheMiss')),
                        h('span', { className: 'uci-small uci-muted' }, `≈ ${String(build.cache.sizeGB)} GB`),
                      ),
                      h('div', { className: 'uci-kv' },
                        h('span', null, t('cacheRestore')),
                        h('span', { className: 'uci-mono' }, `${String(build.cache.restoreMs)} ms`),
                      ),
                      h('div', { className: 'uci-kv' },
                        h('span', null, t('cacheSize')),
                        h('span', { className: 'uci-mono' }, `${String(build.cache.sizeGB)} GB`),
                      ),
                      h('p', { className: 'uci-help' }, t('cacheWarmNote')),
                    ),
                ),
                detail !== null && detail?.project
                  ? h(Card, { title: t('metaProfile') },
                    h('div', { className: 'uci-stack', style: { gap: 6 } },
                      h('div', { className: 'uci-kv' }, h('span', null, t('repo')), h('span', { className: 'uci-mono', style: { overflowWrap: 'anywhere', textAlign: 'right' } }, detail.project.repo)),
                      h('div', { className: 'uci-kv' }, h('span', null, t('projectName')), h('span', null, detail.project.name)),
                      h('div', { className: 'uci-kv' }, h('span', null, t('notifyChannel')), h('span', null, detail.project.notify?.channel === 'none' || !detail.project.notify?.channel ? t('notifyNone') : detail.project.notify.channel)),
                    ),
                  )
                  : null,
              ),
            )
            : null,
        ),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Projects and profiles                                               */
    /* ------------------------------------------------------------------ */

    const PLATFORM_SUGGESTIONS = {
      Android: { executeMethod: 'BuildScript.BuildAndroid', machineTag: 'windows-build', timeoutMinutes: 90 },
      iOS: { executeMethod: 'BuildScript.BuildIOS', machineTag: 'mac-build', timeoutMinutes: 120 },
      StandaloneWindows64: { executeMethod: 'BuildScript.BuildWindows', machineTag: 'windows-build', timeoutMinutes: 90 },
      WebGL: { executeMethod: 'BuildScript.BuildWebGL', machineTag: 'windows-build', timeoutMinutes: 90 },
    }

    function blankProject() {
      return {
        name: '',
        description: '',
        repo: '',
        branch: 'develop',
        unityVersion: '2022.3.62f1',
        notify: { channel: 'none', webhookUrl: '', onCall: '' },
      }
    }

    function blankProfile(projectId) {
      return {
        projectId,
        name: '',
        branch: 'develop',
        platform: 'Android',
        unityVersion: '2022.3.62f1',
        executeMethod: 'BuildScript.BuildAndroid',
        development: true,
        machineTag: 'windows-build',
        artifactTemplate: '{project}_{platform}_{env}_{buildNo}_{sha7}',
        uploadTarget: { kind: 'local', appKey: '', bucket: '' },
        env: 'test',
        timeoutMinutes: 90,
        keepArtifacts: 10,
      }
    }

    function ProjectForm({ t, initial, onClose, onSave }) {
      const [draft, setDraft] = useState(() => ({
        ...blankProject(),
        ...initial,
        notify: { ...blankProject().notify, ...(initial?.notify ?? {}) },
        onCall: Array.isArray(initial?.notify?.onCall) ? initial.notify.onCall.join(', ') : (initial?.onCall ?? ''),
      }))
      const [busy, setBusy] = useState(false)
      const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const setNotify = (key, value) => setDraft(current => ({ ...current, notify: { ...current.notify, [key]: value } }))
      const save = async () => {
        if (busy) return
        setBusy(true)
        const payload = {
          name: draft.name,
          description: draft.description,
          repo: draft.repo,
          branch: draft.branch,
          unityVersion: draft.unityVersion,
          notify: {
            channel: draft.notify.channel,
            webhookUrl: draft.notify.webhookUrl,
            onCall: String(draft.onCall ?? '').split(/[,，、\s]+/).map(item => item.trim()).filter(Boolean),
          },
        }
        const value = await onSave(payload)
        setBusy(false)
        if (value) onClose()
      }
      return h(Modal, {
        title: initial?.id ? t('editProject') : t('addProject'),
        onClose,
        footer: [
          h(Button, { key: 'cancel', tone: 'ghost', onClick: onClose }, t('cancel')),
          h(Button, { key: 'save', tone: 'primary', onClick: () => { void save() }, disabled: busy }, busy ? t('saving') : t('save')),
        ],
      },
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('projectName') }, h(Input, { value: draft.name, onChange: event => set('name', event.target.value), placeholder: 'game-client' })),
          h(Field, { label: t('defaultBranch') }, h(Input, { value: draft.branch, onChange: event => set('branch', event.target.value), placeholder: 'develop' })),
        ),
        h(Field, { label: t('projectDesc') }, h(Input, { value: draft.description, onChange: event => set('description', event.target.value) })),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('repo') }, h(Input, { value: draft.repo, onChange: event => set('repo', event.target.value), placeholder: t('repoPlaceholder') })),
          h(Field, { label: t('unityVersion') }, h(Input, { value: draft.unityVersion, onChange: event => set('unityVersion', event.target.value), placeholder: '2022.3.62f1' })),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('notifyChannel') },
            h(Select, {
              value: draft.notify.channel,
              onChange: event => setNotify('channel', event.target.value),
              options: [
                { value: 'none', label: t('notifyNone') },
                { value: 'wecom', label: t('notifyWecom') },
                { value: 'dingtalk', label: t('notifyDingtalk') },
                { value: 'feishu', label: t('notifyFeishu') },
              ],
            }),
          ),
          h(Field, { label: t('onCall'), hint: t('onCallHint') }, h(Input, { value: draft.onCall, onChange: event => set('onCall', event.target.value), placeholder: '张伟, 李娜' })),
        ),
        draft.notify.channel !== 'none'
          ? h(Field, { label: t('webhookUrl') }, h(Input, { value: draft.notify.webhookUrl, onChange: event => setNotify('webhookUrl', event.target.value), placeholder: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…' }))
          : null,
      )
    }

    function ProfileForm({ t, initial, projects, onClose, onSave }) {
      const [draft, setDraft] = useState(() => ({ ...blankProfile(projects[0]?.id ?? ''), ...initial, uploadTarget: { ...blankProfile('').uploadTarget, ...(initial?.uploadTarget ?? {}) } }))
      const [busy, setBusy] = useState(false)
      const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const setTarget = (key, value) => setDraft(current => ({ ...current, uploadTarget: { ...current.uploadTarget, [key]: value } }))
      const platform = draft.platform
      const changePlatform = next => {
        setDraft(current => {
          const previous = PLATFORM_SUGGESTIONS[current.platform] ?? {}
          const nextSuggestion = PLATFORM_SUGGESTIONS[next] ?? {}
          return {
            ...current,
            platform: next,
            executeMethod: current.executeMethod === previous.executeMethod || current.executeMethod === '' ? nextSuggestion.executeMethod : current.executeMethod,
            machineTag: current.machineTag === previous.machineTag || current.machineTag === '' ? nextSuggestion.machineTag : current.machineTag,
            timeoutMinutes: current.timeoutMinutes === previous.timeoutMinutes ? nextSuggestion.timeoutMinutes : current.timeoutMinutes,
          }
        })
      }
      const save = async () => {
        if (busy) return
        setBusy(true)
        const payload = {
          projectId: draft.projectId,
          name: draft.name,
          branch: draft.branch,
          platform: draft.platform,
          unityVersion: draft.unityVersion,
          executeMethod: draft.executeMethod,
          development: draft.development,
          machineTag: draft.machineTag,
          artifactTemplate: draft.artifactTemplate,
          uploadTarget: draft.uploadTarget,
          env: draft.env,
          timeoutMinutes: Number(draft.timeoutMinutes),
          keepArtifacts: Number(draft.keepArtifacts),
        }
        const value = await onSave(payload)
        setBusy(false)
        if (value) onClose()
      }
      return h(Modal, {
        title: initial?.id ? t('edit') : t('addProfile'),
        subtitle: t('profileCount', { n: projects.length }),
        wide: true,
        onClose,
        footer: [
          h(Button, { key: 'cancel', tone: 'ghost', onClick: onClose }, t('cancel')),
          h(Button, { key: 'save', tone: 'primary', onClick: () => { void save() }, disabled: busy }, busy ? t('saving') : t('save')),
        ],
      },
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('profileName') }, h(Input, { value: draft.name, onChange: event => set('name', event.target.value), placeholder: 'Android-日构建-测试环境' })),
          h(Field, { label: t('projectName') },
            h(Select, {
              value: draft.projectId,
              onChange: event => set('projectId', event.target.value),
              options: projects.map(project => ({ value: project.id, label: project.name })),
            }),
          ),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('profileBranch') }, h(Input, { value: draft.branch, onChange: event => set('branch', event.target.value), placeholder: 'develop' })),
          h(Field, { label: t('platform') },
            h(Select, {
              value: platform,
              onChange: event => changePlatform(event.target.value),
              options: Object.keys(PLATFORM_SUGGESTIONS).map(key => ({ value: key, label: PLATFORM_LABELS[key] ?? key })),
            }),
          ),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('unityVersion') }, h(Input, { value: draft.unityVersion, onChange: event => set('unityVersion', event.target.value), placeholder: '2022.3.62f1' })),
          h(Field, { label: t('machineTag'), hint: t('machineTagHint') }, h(Input, { value: draft.machineTag, onChange: event => set('machineTag', event.target.value), placeholder: 'mac-build' })),
        ),
        h(Field, { label: t('executeMethod'), hint: t('executeMethodHint') }, h(Input, { value: draft.executeMethod, onChange: event => set('executeMethod', event.target.value), placeholder: 'BuildScript.BuildAndroid' })),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('artifactTemplate'), hint: t('artifactTemplateHint') }, h(Input, { value: draft.artifactTemplate, onChange: event => set('artifactTemplate', event.target.value) })),
          h(Field, { label: t('uploadTarget') },
            h(Select, {
              value: draft.uploadTarget.kind,
              onChange: event => setTarget('kind', event.target.value),
              options: [
                { value: 'local', label: t('uploadLocal') },
                { value: 'pgyer', label: t('uploadPgyer') },
                { value: 'oss', label: t('uploadOss') },
              ],
            }),
          ),
        ),
        draft.uploadTarget.kind === 'pgyer'
          ? h(Field, { label: t('appKey') }, h(Input, { value: draft.uploadTarget.appKey ?? '', onChange: event => setTarget('appKey', event.target.value), placeholder: 'pk_…' }))
          : null,
        draft.uploadTarget.kind === 'oss'
          ? h(Field, { label: t('bucket') }, h(Input, { value: draft.uploadTarget.bucket ?? '', onChange: event => setTarget('bucket', event.target.value), placeholder: 'game-ci' }))
          : null,
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('envLabel') },
            h(Select, {
              value: draft.env,
              onChange: event => set('env', event.target.value),
              options: [{ value: 'test', label: t('envTest') }, { value: 'prod', label: t('envProd') }],
            }),
          ),
          h(Field, { label: t('development') },
            h('div', { className: 'uci-switch-labels', style: { height: 34 } },
              h(Switch, { checked: draft.development, onChange: value => set('development', value), label: t('development') }),
              h('span', null, draft.development ? t('devYes') : t('devNo')),
            ),
          ),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('timeoutMinutes') }, h(Input, { type: 'number', min: 10, max: 480, value: draft.timeoutMinutes, onChange: event => set('timeoutMinutes', event.target.value) })),
          h(Field, { label: t('keepArtifacts') }, h(Input, { type: 'number', min: 1, max: 100, value: draft.keepArtifacts, onChange: event => set('keepArtifacts', event.target.value) })),
        ),
      )
    }

    function BuildDrawer({ t, ci, profile, project, onClose, actions }) {
      const [branch, setBranch] = useState(profile.branch)
      const [env, setEnv] = useState(profile.env)
      const [version, setVersion] = useState('')
      const [note, setNote] = useState('')
      const [commit, setCommit] = useState('')
      const [confirming, setConfirming] = useState(false)
      const [busy, setBusy] = useState(false)
      const submit = async () => {
        if (busy) return
        if (env === 'prod' && !confirming) { setConfirming(true); return }
        setBusy(true)
        const value = await actions.queueBuild({
          profileId: profile.id,
          branch: branch.trim(),
          env,
          version: version.trim(),
          note: note.trim(),
          commit: commit.trim(),
          confirm: true,
        })
        setBusy(false)
        if (value) onClose()
      }
      const head = ci.state?.heads?.[`${profile.projectId}:${branch}`]
      return h(Drawer, {
        title: t('buildParams'),
        subtitle: `${project?.name ?? ''} · ${profile.name}`,
        onClose,
        footer: [
          h(Button, { key: 'cancel', tone: 'ghost', onClick: onClose }, t('cancel')),
          h(Button, {
            key: 'go', tone: 'primary', onClick: () => { void submit() }, disabled: busy,
          }, env === 'prod' && confirming ? t('iUnderstand') : t('startBuild')),
        ],
      },
        h('p', { className: 'uci-help' }, t('buildParamsHint')),
        h(Field, { label: t('branchOverride') },
          h(Input, { value: branch, onChange: event => setBranch(event.target.value), placeholder: profile.branch }),
        ),
        head !== undefined
          ? h('p', { className: 'uci-help uci-mono', style: { marginTop: -4 } }, `${head.sha} ${head.subject}`)
          : null,
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('envLabel') },
            h(Select, {
              value: env,
              onChange: event => { setEnv(event.target.value); setConfirming(false) },
              options: [{ value: 'test', label: t('envTest') }, { value: 'prod', label: t('envProd') }],
            }),
          ),
          h(Field, { label: t('versionLabel') }, h(Input, { value: version, onChange: event => setVersion(event.target.value), placeholder: '1.4.0' })),
        ),
        h(Field, { label: t('commitLabel'), hint: t('commitPlaceholder') },
          h(Input, { value: commit, onChange: event => setCommit(event.target.value), placeholder: 'a1b2c3d / feature/battle' }),
        ),
        h(Field, { label: t('noteLabel') }, h(Textarea, { value: note, onChange: event => setNote(event.target.value), placeholder: t('notePlaceholder'), rows: 3 })),
        env === 'prod'
          ? h('div', { className: 'uci-failure', style: { borderColor: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent)', background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1))' } },
            h('div', { className: 'uci-failure-head', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, h(IconWarning, { size: 15 }), t('prodConfirmTitle')),
            h('div', { className: 'uci-hint' }, t('prodConfirmBody')),
          )
          : null,
        h('p', { className: 'uci-help' }, t('paramsHint')),
      )
    }

    function ProjectsPage({ t, ci, actions, onOpenParams, onOpenBuild, requestConfirm }) {
      const { state, now } = ci
      const [projectForm, setProjectForm] = useState(null)
      const [profileForm, setProfileForm] = useState(null)
      const projects = state?.projects ?? []
      const profiles = state?.profiles ?? []
      const profileStats = state?.profileStats ?? {}

      const uploadLabel = profile => {
        const kind = profile.uploadTarget?.kind ?? 'local'
        return kind === 'pgyer' ? t('uploadPgyer') : kind === 'oss' ? t('uploadOss') : t('uploadLocal')
      }

      return h('div', { className: 'uci-content' },
        h('div', { className: 'uci-page-head' },
          h('div', null,
            h('h1', { className: 'uci-h1' }, t('projectsTitle')),
            h('p', { className: 'uci-sub' }, t('projectsSubtitle')),
          ),
          h('div', { className: 'uci-head-actions' },
            h(Button, { onClick: () => setProjectForm({}) }, h(IconFolder, { size: 15 }), t('addProject')),
            h(Button, { tone: 'primary', onClick: () => setProfileForm({ projectId: projects[0]?.id }), disabled: projects.length === 0 }, h(IconCube, { size: 15 }), t('addProfile')),
          ),
        ),

        projects.length === 0
          ? h(Empty, null, t('noProject'))
          : h('div', { className: 'uci-stack' },
            projects.map(project => h(Card, { key: project.id },
              h('div', { className: 'uci-project' },
                h('div', { className: 'uci-project-head' },
                  h('div', { style: { minWidth: 0 } },
                    h('div', { className: 'uci-project-name' },
                      project.name,
                      h(Pill, { tone: 'idle' }, t('profileCount', { n: profiles.filter(profile => profile.projectId === project.id).length })),
                      project.notify?.channel && project.notify.channel !== 'none'
                        ? h(Pill, { tone: 'brand' }, project.notify.channel === 'wecom' ? t('notifyWecom') : project.notify.channel === 'dingtalk' ? t('notifyDingtalk') : t('notifyFeishu'))
                        : null,
                    ),
                    h('div', { className: 'uci-project-meta' },
                      h('span', { className: 'uci-mono' }, project.repo),
                      h('span', null, project.branch),
                      h('span', null, `Unity ${project.unityVersion}`),
                      project.description ? h('span', null, project.description) : null,
                    ),
                  ),
                  h('div', { className: 'uci-head-actions' },
                    h(Button, { size: 'sm', onClick: () => setProfileForm({ projectId: project.id }) }, t('addProfile')),
                    h(Button, { size: 'sm', tone: 'ghost', onClick: () => setProjectForm({ ...project, onCall: (project.notify?.onCall ?? []).join(', ') }) }, t('edit')),
                    h(Button, {
                      size: 'sm', tone: 'ghost',
                      onClick: () => requestConfirm({
                        title: t('deleteProject'),
                        message: t('deleteProjectConfirm', { name: project.name }),
                        action: () => actions.deleteProject(project.id),
                      }),
                    }, t('delete')),
                  ),
                ),

                profiles.filter(profile => profile.projectId === project.id).length === 0
                  ? h('p', { className: 'uci-help' }, t('noProfiles'))
                  : h('div', { className: 'uci-profiles' },
                    profiles.filter(profile => profile.projectId === project.id).map(profile => {
                      const stats = profileStats[profile.id]
                      const active = stats?.activeBuildId !== null && stats?.activeBuildId !== undefined
                      return h('div', { key: profile.id, className: 'uci-profile' },
                        h('div', { className: 'uci-profile-main' },
                          h('div', { className: 'uci-profile-name' },
                            profile.name,
                            h(PlatformPill, { platform: profile.platform }),
                            profile.development ? h(Pill, { tone: 'brand' }, 'Development') : null,
                            profile.env === 'prod' ? h(Pill, { tone: 'warn' }, t('envShortProd')) : null,
                          ),
                          h('div', { className: 'uci-profile-fields' },
                            h('span', { className: 'uci-mono' }, profile.branch),
                            h('span', { className: 'uci-mono' }, profile.executeMethod),
                            h('span', null, profile.machineTag),
                            h('span', null, profile.unityVersion),
                            h('span', null, uploadLabel(profile)),
                            h('span', null, `${String(profile.timeoutMinutes)}m · ${t('keepArtifacts')} ${String(profile.keepArtifacts)}`),
                          ),
                        ),
                        h('div', { className: 'uci-profile-actions' },
                          h(Button, { size: 'sm', onClick: () => onOpenParams(profile) }, t('params')),
                          h(Button, {
                            size: 'sm', tone: 'primary',
                            onClick: () => { void actions.queueBuild({ profileId: profile.id }) },
                          }, h(IconBuild, { size: 13 }), t('runBuild')),
                          h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-icon uci-btn-ghost', title: t('duplicate'), onClick: () => { void actions.duplicateProfile(profile.id) } }, h(IconCopy, { size: 14 })),
                          h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-icon uci-btn-ghost', title: t('edit'), onClick: () => setProfileForm({ ...profile }) }, h(IconEdit, { size: 14 })),
                          h('button', {
                            type: 'button', className: 'uci-btn uci-btn-sm uci-btn-icon uci-btn-ghost uci-btn-danger', title: t('delete'),
                            onClick: () => requestConfirm({
                              title: t('delete'),
                              message: t('deleteProfileConfirm', { name: profile.name }),
                              action: () => actions.deleteProfile(profile.id),
                            }),
                          }, h(IconTrash, { size: 14 })),
                        ),
                        h('div', { className: 'uci-profile-last' },
                          stats?.lastBuildId
                            ? h('span', { className: 'uci-row', style: { gap: 6 } },
                              h('span', null, t('lastBuild')),
                              h(StatusPill, { t, status: stats.lastStatus }),
                              h('button', {
                                type: 'button', className: 'uci-btn uci-btn-sm uci-btn-ghost uci-mono',
                                onClick: () => onOpenBuild(stats.lastBuildId),
                              }, `#${String(stats.lastNumber)} · ${stats.lastCommit ?? ''}`),
                              h('span', null, relTime(t, stats.lastAt)),
                              h('span', { className: 'uci-spacer' }),
                              h(Spark, { builds: stats.recent ?? [] }),
                            )
                            : h('span', null, t('neverBuilt')),
                          active ? h(Pill, { tone: 'warn' }, t('statusActive')) : null,
                          h('span', { className: 'uci-spacer' }),
                          h('span', { className: 'uci-mono' }, `${String(profile.keepArtifacts)} × ${profile.platform}`),
                        ),
                      )
                    }),
                  ),
              ),
            )),
          ),

        projectForm !== null
          ? h(ProjectForm, {
            t,
            initial: projectForm,
            onClose: () => setProjectForm(null),
            onSave: payload => actions.saveProject(payload, projectForm.id),
          })
          : null,
        profileForm !== null
          ? h(ProfileForm, {
            t,
            initial: profileForm,
            projects,
            onClose: () => setProfileForm(null),
            onSave: payload => actions.saveProfile(payload, profileForm.id),
          })
          : null,
      )
    }

    /* ------------------------------------------------------------------ */
    /* Schedules                                                           */
    /* ------------------------------------------------------------------ */

    const PRESET_LABEL_KEYS = {
      'weekday-2200': 'presetWeekday',
      'daily-0600': 'presetDaily',
      'every-4h': 'presetEvery4h',
      'friday-1800': 'presetFriday',
      custom: 'presetCustom',
    }

    const RUN_LABEL_KEYS = {
      queued: 'runQueued',
      success: 'runSuccess',
      failed: 'runFailed',
      skipped: 'runSkipped',
    }

    function presetLabel(t, preset) {
      return t(PRESET_LABEL_KEYS[preset] ?? 'presetCustom')
    }

    function ScheduleForm({ t, ci, initial, onClose, onSave }) {
      const presets = ci.state?.presets ?? []
      const profiles = ci.state?.profiles ?? []
      const [draft, setDraft] = useState(() => ({
        name: '',
        profileId: profiles[0]?.id ?? '',
        preset: 'weekday-2200',
        cron: '0 22 * * 1-5',
        skipNoChanges: true,
        enabled: true,
        onCall: '',
        ...(initial ?? {}),
        onCall: Array.isArray(initial?.onCall) ? initial.onCall.join(', ') : (initial?.onCall ?? ''),
      }))
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const choosePreset = id => {
        const preset = presets.find(candidate => candidate.id === id)
        setDraft(current => ({ ...current, preset: id, cron: id === 'custom' ? current.cron : (preset?.cron ?? current.cron) }))
      }
      const save = async () => {
        if (busy) return
        setBusy(true)
        setError(null)
        const payload = {
          name: draft.name,
          profileId: draft.profileId,
          cron: draft.cron,
          skipNoChanges: draft.skipNoChanges,
          enabled: draft.enabled,
          onCall: String(draft.onCall ?? '').split(/[,，、\s]+/).map(item => item.trim()).filter(Boolean),
        }
        try {
          const value = await onSave(payload)
          if (value) onClose()
        } catch (failure) {
          setError(t('cronInvalid', { reason: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setBusy(false)
        }
      }
      return h(Modal, {
        title: initial?.id ? t('editSchedule') : t('addSchedule'),
        onClose,
        footer: [
          h(Button, { key: 'cancel', tone: 'ghost', onClick: onClose }, t('cancel')),
          h(Button, { key: 'save', tone: 'primary', onClick: () => { void save() }, disabled: busy }, busy ? t('saving') : t('save')),
        ],
      },
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('scheduleName') }, h(Input, { value: draft.name, onChange: event => set('name', event.target.value), placeholder: 'Android 每日构建' })),
          h(Field, { label: t('filterProfile') },
            h(Select, {
              value: draft.profileId,
              onChange: event => set('profileId', event.target.value),
              options: profiles.map(profile => ({ value: profile.id, label: profile.name })),
            }),
          ),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('preset') },
            h(Select, {
              value: draft.preset,
              onChange: event => choosePreset(event.target.value),
              options: presets.map(preset => ({ value: preset.id, label: presetLabel(t, preset.id) })),
            }),
          ),
          h(Field, { label: t('cron'), hint: t('cronHint') },
            h(Input, { value: draft.cron, onChange: event => { set('cron', event.target.value); set('preset', 'custom') }, className: 'uci-input uci-mono', placeholder: '0 22 * * 1-5' }),
          ),
        ),
        error !== null ? h('p', { className: 'uci-help', style: { color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
        h('div', { className: 'uci-switch-row' },
          h('div', null,
            h('div', { style: { fontSize: 13, fontWeight: 560 } }, t('noChangePolicy')),
            h('div', { className: 'uci-help' }, draft.skipNoChanges ? t('skipNoChanges') : t('alwaysBuild')),
          ),
          h(Select, {
            value: draft.skipNoChanges ? 'skip' : 'build',
            onChange: event => set('skipNoChanges', event.target.value === 'skip'),
            options: [{ value: 'skip', label: t('skipNoChanges') }, { value: 'build', label: t('alwaysBuild') }],
            style: { maxWidth: 280 },
          }),
        ),
        h('div', { className: 'uci-grid-2' },
          h(Field, { label: t('onCallForSchedule'), hint: t('onCallHint') }, h(Input, { value: draft.onCall, onChange: event => set('onCall', event.target.value), placeholder: '张伟, 李娜' })),
          h(Field, { label: t('enabled') },
            h('div', { className: 'uci-switch-labels', style: { height: 34 } },
              h(Switch, { checked: draft.enabled, onChange: value => set('enabled', value), label: t('enabled') }),
              h('span', null, draft.enabled ? t('enabled') : t('paused')),
            ),
          ),
        ),
      )
    }

    function SchedulesPage({ t, ci, actions, onOpenBuild, requestConfirm }) {
      const { state, now } = ci
      const [form, setForm] = useState(null)
      const schedules = state?.schedules ?? []
      const profiles = state?.profiles ?? []
      const profileById = new Map(profiles.map(profile => [profile.id, profile]))

      return h('div', { className: 'uci-content' },
        h('div', { className: 'uci-page-head' },
          h('div', null,
            h('h1', { className: 'uci-h1' }, t('schedulesTitle')),
            h('p', { className: 'uci-sub' }, t('schedulesSubtitle')),
          ),
          h('div', { className: 'uci-head-actions' },
            h(Button, { tone: 'primary', onClick: () => setForm({}), disabled: profiles.length === 0 }, h(IconCalendar, { size: 15 }), t('addSchedule')),
          ),
        ),

        schedules.length === 0
          ? h(Empty, null, t('noRuns'))
          : h('div', { className: 'uci-stack' },
            schedules.map(schedule => {
              const profile = profileById.get(schedule.profileId)
              return h(Card, { key: schedule.id, className: 'uci-schedule' },
                h('div', { className: 'uci-schedule-head' },
                  h('div', { style: { minWidth: 0 } },
                    h('div', { className: 'uci-row', style: { gap: 8 } },
                      h('h2', { className: 'uci-card-title' }, schedule.name),
                      h(Pill, { tone: schedule.enabled ? 'success' : 'idle' }, schedule.enabled ? t('enabled') : t('paused')),
                      h('span', { className: 'uci-cron' }, schedule.cron),
                      h(Pill, { tone: 'idle' }, presetLabel(t, schedule.preset)),
                    ),
                    h('div', { className: 'uci-project-meta' },
                      h('span', null, profile?.name ?? t('unknown')),
                      h('span', null, `${t('nextRun')}: ${schedule.nextRunAt ? timeText(schedule.nextRunAt) : t('neverRuns')}`),
                      h('span', null, `${t('noChangePolicy')}: ${schedule.skipNoChanges ? t('skipNoChanges') : t('alwaysBuild')}`),
                      schedule.onCall?.length > 0 ? h('span', null, `${t('onCall')}: ${schedule.onCall.join(', ')}`) : null,
                    ),
                  ),
                  h('div', { className: 'uci-head-actions' },
                    h('div', { className: 'uci-switch-labels' },
                      h(Switch, { checked: schedule.enabled, onChange: value => { void actions.toggleSchedule(schedule, value) }, label: t('enabled') }),
                    ),
                    h(Button, { size: 'sm', onClick: () => { void actions.runSchedule(schedule.id) } }, h(IconPlay, { size: 13 }), t('runNow')),
                    h(Button, { size: 'sm', tone: 'ghost', onClick: () => setForm({ ...schedule }) }, t('edit')),
                    h(Button, {
                      size: 'sm', tone: 'ghost',
                      onClick: () => requestConfirm({
                        title: t('delete'),
                        message: t('deleteScheduleConfirm', { name: schedule.name }),
                        action: () => actions.deleteSchedule(schedule.id),
                      }),
                    }, t('delete')),
                  ),
                ),
                h('div', null,
                  h('div', { className: 'uci-label', style: { marginBottom: 6 } }, t('lastRuns')),
                  (schedule.runs ?? []).length === 0
                    ? h('p', { className: 'uci-help' }, t('noRuns'))
                    : h('div', { className: 'uci-runs' },
                      (schedule.runs ?? []).slice(0, 5).map((run, index) => h('div', { key: `${String(run.at)}-${String(index)}`, className: 'uci-run', 'data-result': run.result },
                        h('span', null, timeShort(run.at)),
                        h('span', { className: 'uci-run-result' }, t(RUN_LABEL_KEYS[run.result] ?? 'runQueued')),
                        h('span', null,
                          run.buildId
                            ? h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-btn-ghost uci-mono', onClick: () => onOpenBuild(run.buildId) }, '→ 日志')
                            : (run.note ?? ''),
                        ),
                      )),
                    ),
                ),
              )
            }),
          ),

        form !== null
          ? h(ScheduleForm, {
            t, ci,
            initial: form,
            onClose: () => setForm(null),
            onSave: payload => actions.saveSchedule(payload, form.id),
          })
          : null,
      )
    }

    /* ------------------------------------------------------------------ */
    /* Machines                                                            */
    /* ------------------------------------------------------------------ */

    function diskTone(percent) {
      if (percent >= 90) return 'error'
      if (percent >= 80) return 'warn'
      return 'ok'
    }

    function MachinesPage({ t, ci, actions, onOpenBuild, requestConfirm }) {
      const { state, now } = ci
      const machines = state?.machines ?? []
      const sorted = [...machines].sort((left, right) => {
        const rank = machine => (machine.status === 'busy' ? 0 : machine.status === 'idle' ? 1 : 2)
        return rank(left) - rank(right) || left.name.localeCompare(right.name)
      })
      const builds = state?.builds ?? []

      return h('div', { className: 'uci-content' },
        h('div', { className: 'uci-page-head' },
          h('div', null,
            h('h1', { className: 'uci-h1' }, t('machinesTitle')),
            h('p', { className: 'uci-sub' }, t('machinesSubtitle')),
          ),
        ),
        machines.length === 0
          ? h(Empty, null, t('machineEmpty'))
          : h('div', { className: 'uci-machines' },
            sorted.map(machine => {
              const percent = machine.disk.totalGB > 0 ? Math.round((machine.disk.usedGB / machine.disk.totalGB) * 100) : 0
              const tone = diskTone(percent)
              const current = machine.currentBuildId ? builds.find(build => build.id === machine.currentBuildId) : null
              return h('section', { key: machine.id, className: 'uci-machine', 'data-status': machine.status },
                h('div', { className: 'uci-machine-head' },
                  h('div', { style: { minWidth: 0 } },
                    h('div', { className: 'uci-machine-name' },
                      h(IconMachine, { size: 15 }),
                      machine.name,
                      h(Pill, {
                        tone: machine.status === 'busy' ? 'brand' : machine.status === 'idle' ? 'success' : 'idle',
                      }, machine.status === 'busy' ? t('machineBusy') : machine.status === 'idle' ? t('machineIdle') : t('machineOffline')),
                    ),
                    h('div', { className: 'uci-machine-os' }, `${machine.os} · ${machine.ip} · Unity ${machine.unityVersion}`),
                  ),
                  h('button', {
                    type: 'button', className: 'uci-btn uci-btn-sm uci-btn-ghost', title: t('clearCache'),
                    onClick: () => requestConfirm({
                      title: t('clearCache'),
                      message: t('clearCacheConfirm', { name: machine.name }),
                      action: () => actions.clearCache(machine),
                    }),
                  }, t('clearCache')),
                ),
                current !== null
                  ? h('div', { className: 'uci-row', style: { gap: 6 } },
                    h('span', { className: 'uci-small uci-muted' }, t('currentBuild')),
                    h('button', { type: 'button', className: 'uci-btn uci-btn-sm uci-mono', onClick: () => onOpenBuild(current.id) }, `#${String(current.number)} ${current.profileName}`),
                  )
                  : h('div', { className: 'uci-small uci-muted' }, machine.status === 'offline' ? `${t('lastSeen')}: ${relTime(t, machine.lastSeenAt)}` : `${t('currentBuild')}: —`),
                h('div', { className: 'uci-stack', style: { gap: 6 } },
                  h('div', { className: 'uci-kv' },
                    h('span', null, t('disk')),
                    h('span', { className: 'uci-mono', style: { color: tone === 'error' ? 'var(--dsw-alias-state-error-primary)' : tone === 'warn' ? 'var(--dsw-alias-state-warn-primary)' : undefined } },
                      t('diskUsage', { used: machine.disk.usedGB, total: machine.disk.totalGB }), ` · ${String(percent)}%`),
                  ),
                  h('div', { className: 'uci-bar', role: 'progressbar', 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100 },
                    h('div', { className: 'uci-bar-fill', 'data-tone': tone, style: { width: `${String(Math.min(100, percent))}%` } }),
                  ),
                  tone === 'error' ? h('p', { className: 'uci-help', style: { color: 'var(--dsw-alias-state-error-primary)' } }, t('diskCritical'))
                    : tone === 'warn' ? h('p', { className: 'uci-help', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, t('diskWarn'))
                      : null,
                ),
                h('div', { className: 'uci-kv' }, h('span', null, t('libraryCache')), h('span', { className: 'uci-mono' }, `${String(machine.cacheGB)} GB`)),
                h('div', { className: 'uci-tags' },
                  (machine.tags ?? []).map(tag => h(Pill, { key: tag, tone: 'idle' }, tag)),
                ),
              )
            }),
          ),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Settings                                                            */
    /* ------------------------------------------------------------------ */

    const NOTIFY_TONES = { sent: 'success', skipped: 'idle', failed: 'error', pending: 'warn' }

    function SettingsDialog({ t, ci, actions, onClose }) {
      const { state, now } = ci
      const [retention, setRetention] = useState(String(state?.settings?.defaultRetention ?? 10))
      const [policy, setPolicy] = useState(state?.settings?.successPolicy ?? 'prod-scheduled')
      const [deliver, setDeliver] = useState(state?.settings?.deliverWebhooks === true)
      const [busy, setBusy] = useState(false)
      const isAdmin = state?.user?.role === 'admin'
      const notifications = state?.notifications ?? []

      const savePolicy = async () => {
        if (busy) return
        setBusy(true)
        await actions.saveSettings({
          defaultRetention: Number(retention),
          successPolicy: policy,
          deliverWebhooks: deliver,
        })
        setBusy(false)
      }

      return h(Modal, {
        title: t('settingsTitle'),
        subtitle: t('settingsSubtitle'),
        wide: true,
        onClose,
        footer: [h(Button, { key: 'close', onClick: onClose }, t('close'))],
      },
        h(Card, { title: t('settingsUser') },
          h('div', { className: 'uci-grid-2' },
            h(Field, { label: t('nameLabel') }, h(Input, { value: state?.user?.name ?? '', readOnly: true })),
            h(Field, { label: t('userRole'), hint: t('roleHint') },
              h(Select, {
                value: state?.user?.role ?? 'member',
                onChange: event => { void actions.saveSettings({ role: event.target.value }) },
                options: [{ value: 'admin', label: t('roleAdmin') }, { value: 'member', label: t('roleMember') }],
              }),
            ),
          ),
        ),

        h(Card, { title: t('retentionTitle') },
          h('div', { className: 'uci-grid-2' },
            h(Field, { label: t('defaultRetention'), hint: t('retentionHint') },
              h(Input, { type: 'number', min: 1, max: 100, value: retention, disabled: !isAdmin, onChange: event => setRetention(event.target.value) }),
            ),
            h(Field, { label: t('successNotify'), hint: t('failureNotify') },
              h(Select, {
                value: policy,
                disabled: !isAdmin,
                onChange: event => setPolicy(event.target.value),
                options: [
                  { value: 'prod-scheduled', label: t('successPolicyProd') },
                  { value: 'all', label: t('successPolicyAll') },
                  { value: 'off', label: t('successPolicyOff') },
                ],
              }),
            ),
          ),
          h(SwitchRow, {
            title: t('deliverWebhooks'),
            hint: t('deliverHint'),
            checked: deliver,
            onChange: value => { if (isAdmin) setDeliver(value) },
          }),
          h('div', { className: 'uci-row', style: { justifyContent: 'flex-end' } },
            h(Button, { tone: 'primary', onClick: () => { void savePolicy() }, disabled: busy || !isAdmin }, busy ? t('saving') : t('save')),
          ),
        ),

        h(Card, { title: t('notificationsTitle') },
          notifications.length === 0
            ? h('p', { className: 'uci-help' }, t('notificationsEmpty'))
            : h('div', { className: 'uci-notify' },
              notifications.map(item => h('div', { key: item.id, className: 'uci-notify-row' },
                h(Pill, { tone: item.kind === 'failure' ? 'error' : 'success' }, item.kind === 'failure' ? t('statusFailed') : t('statusSuccess')),
                h('div', { style: { minWidth: 0 } },
                  h('div', { className: 'uci-notify-title' },
                    item.title,
                    item.mention ? h(Pill, { tone: 'warn' }, item.mention) : null,
                    h(Pill, { tone: NOTIFY_TONES[item.delivered] ?? 'idle' }, item.delivered === 'sent' ? t('notificationSent') : item.delivered === 'failed' ? t('notificationFailed') : item.delivered === 'pending' ? t('notificationPending') : t('notificationSkipped')),
                  ),
                  h('div', { className: 'uci-notify-summary' }, item.summary),
                  h('div', { className: 'uci-help', style: { marginTop: 3 } },
                    `${timeText(item.at)} · ${item.channel === 'none' ? t('notifyNone') : item.channel}`,
                    item.reason ? ` · ${item.reason}` : '',
                  ),
                ),
                item.delivered === 'skipped' || item.delivered === 'failed'
                  ? h(Button, { size: 'sm', onClick: () => { void actions.resendNotification(item.id) } }, t('notificationResend'))
                  : null,
              )),
            ),
        ),

        h(Card, { title: t('serverTitle') },
          h('div', { className: 'uci-meta-grid' },
            h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('serverRunner')), h('div', { className: 'uci-meta-val' }, t('serverRunnerSimulated'))),
            h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('serverPace')), h('div', { className: 'uci-meta-val' }, state?.server?.pace ?? '—')),
            h('div', { className: 'uci-meta-item' }, h('div', { className: 'uci-meta-key' }, t('serverUptime')), h('div', { className: 'uci-meta-val' }, duration(t, state?.server?.startedAt ? now - state.server.startedAt : 0))),
            h('div', { className: 'uci-meta-item', style: { gridColumn: '1 / -1' } },
              h('div', { className: 'uci-meta-key' }, t('serverStateFile')),
              h('div', { className: 'uci-meta-val uci-mono', style: { overflowWrap: 'anywhere' } }, state?.server?.stateFile ?? '—'),
            ),
          ),
          h('p', { className: 'uci-help', style: { marginTop: 10 } }, t('dataNote')),
        ),
      )
    }

    function ConfirmDialog({ t, state, onClose }) {
      const [busy, setBusy] = useState(false)
      const run = async () => {
        if (busy) return
        setBusy(true)
        await state.action()
        setBusy(false)
        onClose()
      }
      return h(Modal, {
        title: state.title ?? t('confirm'),
        onClose,
        footer: [
          h(Button, { key: 'cancel', tone: 'ghost', onClick: onClose }, t('cancel')),
          h(Button, { key: 'go', tone: 'primary', onClick: () => { void run() }, disabled: busy }, busy ? t('saving') : t('confirm')),
        ],
      }, h('p', { style: { margin: 0 } }, state.message))
    }

    function Toasts({ toasts }) {
      return h('div', { className: 'uci-toasts', role: 'status', 'aria-live': 'polite' },
        toasts.map(item => h('div', { key: item.id, className: 'uci-toast', 'data-tone': item.tone },
          item.tone === 'success' ? h(IconCheck, { size: 15 }) : item.tone === 'error' || item.tone === 'warn' ? h(IconWarning, { size: 15 }) : null,
          h('span', null, item.text),
        )),
      )
    }

    /* ------------------------------------------------------------------ */
    /* Page shell                                                          */
    /* ------------------------------------------------------------------ */

    /**
     * Contain a render failure to the page body. Without this, one throwing
     * component unmounts the whole main panel and the user sees a blank page
     * with no explanation.
     */
    class PageBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error, info) {
        // The console keeps the component stack for a bug report.
        console.error('[unity-ci] page failed to render', error, info?.componentStack)
      }

      render() {
        if (this.state.error === null) return this.props.children
        const error = this.state.error
        return h('div', { className: 'uci-content' },
          h('div', { className: 'uci-failure', role: 'alert' },
            h('div', { className: 'uci-failure-head' }, h(IconWarning, { size: 15 }), this.props.title),
            h('div', { className: 'uci-failure-line' }, error instanceof Error ? error.message : String(error)),
            h('div', { className: 'uci-row', style: { marginTop: 8 } },
              h(Button, {
                size: 'sm',
                onClick: () => this.setState({ error: null }),
              }, this.props.retry),
            ),
          ),
        )
      }
    }

    function CiApp(props) {
      const t = useMemo(() => makeT(props.t ?? (key => key)), [props.t])
      const ci = useCiStore()
      const [toasts, setToasts] = useState([])
      const [route, setRoute] = useState(parseHash)
      const [drawerProfile, setDrawerProfile] = useState(null)
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [confirmState, setConfirmState] = useState(null)

      const notify = useCallback((text, tone = 'info') => {
        const id = `${String(Date.now())}-${String(Math.random()).slice(2)}`
        setToasts(current => [...current.slice(-3), { id, text, tone }])
        setTimeout(() => setToasts(current => current.filter(item => item.id !== id)), 4600)
      }, [])

      const actions = useActions(t, ci, notify)

      useEffect(() => {
        const onHash = () => setRoute(parseHash())
        window.addEventListener('hashchange', onHash)
        return () => window.removeEventListener('hashchange', onHash)
      }, [])

      const navigate = useCallback((tab, buildId = null) => {
        const hash = hashFor(tab, buildId)
        setRoute({ tab, buildId })
        if (window.location.hash !== hash) window.location.hash = hash
      }, [])

      const openBuild = useCallback(id => navigate('builds', id), [navigate])

      const requestConfirm = useCallback(state => setConfirmState(state), [])

      const rerunBuild = useCallback(build => {
        if (build.env === 'prod') {
          requestConfirm({
            title: t('prodConfirmTitle'),
            message: t('prodConfirmBody'),
            action: () => actions.rerunBuild(build, true),
          })
          return
        }
        void actions.rerunBuild(build)
      }, [actions, requestConfirm, t])

      const state = ci.state
      const drawerContext = drawerProfile === null ? null : ci.state?.projects?.find(project => project.id === drawerProfile.projectId) ?? null

      const tabs = [
        { id: 'builds', label: t('tabBuilds'), icon: IconList },
        { id: 'projects', label: t('tabProjects'), icon: IconFolder },
        { id: 'schedules', label: t('tabSchedules'), icon: IconCalendar },
        { id: 'machines', label: t('tabMachines'), icon: IconMachine },
      ]

      let content = null
      if (state === null) {
        content = h('div', { className: 'uci-content' },
          ci.failure !== null
            ? h('div', { className: 'uci-stack' },
              h(Empty, null, `${t('loadFailed')} ${failureText(t, ci.failure)}`.trim()),
              h('div', { className: 'uci-row', style: { justifyContent: 'center' } }, h(Button, { onClick: () => { void ci.load() } }, t('retry'))),
            )
            : h(Empty, null, t('loading')),
        )
      } else if (route.buildId !== null) {
        content = h(BuildDetailPage, { t, ci, buildId: route.buildId, actions, onBack: () => navigate('builds'), onOpenBuild: openBuild })
      } else if (route.tab === 'projects') {
        content = h(ProjectsPage, {
          t, ci, actions,
          onOpenParams: profile => setDrawerProfile(profile),
          onOpenBuild: openBuild,
          requestConfirm,
        })
      } else if (route.tab === 'schedules') {
        content = h(SchedulesPage, { t, ci, actions, onOpenBuild: openBuild, requestConfirm })
      } else if (route.tab === 'machines') {
        content = h(MachinesPage, { t, ci, actions, onOpenBuild: openBuild, requestConfirm })
      } else {
        content = h(BuildsPage, {
          t, ci, actions,
          onOpen: build => navigate('builds', build.id),
          onOpenParams: profile => setDrawerProfile(profile),
          onCancel: build => { void actions.cancelBuild(build.id) },
          onRerun: rerunBuild,
        })
      }

      return h('div', { className: 'uci-page', 'data-unity-ci': 'page' },
        h('style', { key: 'styles' }, STYLES),
        h('header', { className: 'uci-top' },
          h('div', { className: 'uci-brand' },
            h('span', { className: 'uci-logo' }, h(IconCube, { size: 18 })),
            h('div', { className: 'uci-brand-text' },
              h('div', { className: 'uci-brand-title' }, t('appTitle')),
              h('div', { className: 'uci-brand-sub' }, t('appSubtitle')),
            ),
          ),
          h('nav', { className: 'uci-tabs', 'aria-label': t('appTitle') },
            tabs.map(tab => h('button', {
              key: tab.id, type: 'button', className: 'uci-tab',
              'data-active': route.tab === tab.id && route.buildId === null ? 'true' : 'false',
              'aria-current': route.tab === tab.id && route.buildId === null ? 'page' : undefined,
              onClick: () => navigate(tab.id),
            }, tab.label)),
          ),
          h('div', { className: 'uci-top-right' },
            h('span', { className: 'uci-conn', 'data-on': ci.connection === 'open' ? 'true' : 'false', title: ci.connection === 'open' ? t('connected') : ci.connection === 'closed' ? t('disconnected') : t('reconnecting') },
              h('span', { className: 'uci-conn-dot', 'aria-hidden': true }),
              ci.connection === 'open' ? t('connected') : ci.connection === 'closed' ? t('disconnected') : t('reconnecting'),
            ),
            state !== null
              ? h('span', { className: 'uci-user' }, h(IconUser, { size: 13 }), h('b', null, state.user?.name ?? '—'), state.user?.role === 'admin' ? t('roleAdmin') : t('roleMember'))
              : null,
            h('button', {
              type: 'button', className: 'uci-btn uci-btn-icon uci-btn-ghost', title: t('settings'),
              onClick: () => setSettingsOpen(true), 'aria-label': t('settings'),
            }, h(IconSettings, { size: 17 })),
          ),
        ),
        h('div', { className: 'uci-body' },
          h('div', { className: 'uci-scroll' },
            h(PageBoundary, { title: t('renderFailed'), retry: t('retry') }, content),
          ),
        ),
        drawerProfile !== null
          ? h(BuildDrawer, {
            t, ci, profile: drawerProfile, project: drawerContext,
            onClose: () => setDrawerProfile(null),
            actions,
          })
          : null,
        settingsOpen && state !== null
          ? h(SettingsDialog, { t, ci, actions, onClose: () => setSettingsOpen(false) })
          : null,
        confirmState !== null
          ? h(ConfirmDialog, { t, state: confirmState, onClose: () => setConfirmState(null) })
          : null,
        h(Toasts, { toasts }),
      )
    }

    function CiIcon({ size = 22, active }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: active ? 1.9 : 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M12 2.9 20 7.2v9.6L12 21.1 4 16.8V7.2L12 2.9Z' }),
        h('path', { d: 'M4 7.2 12 11.6l8-4.4M12 11.6v9.5', opacity: .7 }),
        h('path', { d: 'M9.8 14.1v4.1l3.9-2.1-3.9-2Z', fill: 'currentColor', stroke: 'none' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'unity-ci: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 6,
          label: () => t('panel'),
          locale: NS,
        }, CiIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, CiApp))

        // A notification links to `#unity-ci/build/<id>`; opening that URL
        // should land on the build center rather than the Conversation. The
        // panel is registered asynchronously, so retry briefly.
        ctx.effect(() => {
          let cancelled = false
          let timer = null
          const open = (attempt = 0) => {
            if (cancelled) return
            if (!/^#unity-ci(\/|$)/.test(window.location.hash)) return
            try {
              ctx.layout?.selectPanel?.(PANEL_ID)
            } catch {
              if (attempt < 24) timer = setTimeout(() => open(attempt + 1), 150)
            }
          }
          const onHash = () => open()
          window.addEventListener('hashchange', onHash)
          timer = setTimeout(() => open(), 200)
          return () => {
            cancelled = true
            if (timer !== null) clearTimeout(timer)
            window.removeEventListener('hashchange', onHash)
          }
        }, 'unity-ci: deep links')
      },
    }
  },
})
