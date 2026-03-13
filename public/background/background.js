import { defaultConfiguration } from "./configuration.js";
import { configStrategy, domainStrategy, secDomainStrategy } from "./strategy.js";

// 默认配置
const DEFAULT_CONFIG = {
  enableAutoGroup: true, // 是否启动自动分组
  enableShowGroupTitle: true, // 是否显示分组名称
  groupTabNum: 1, // 满足多少个tab时才进行分组
  groupStrategy: 2, // 分组策略
  configuration: defaultConfiguration // 配置文件内容
};
// 全局的用户配置
let userConfig = DEFAULT_CONFIG;

// 定义分组策略
const GROUP_STRATEGY_MAP = new Map();
GROUP_STRATEGY_MAP.set(1, domainStrategy);
GROUP_STRATEGY_MAP.set(2, secDomainStrategy);
GROUP_STRATEGY_MAP.set(3, configStrategy);

// 存储groupKey和对应的groupId
const GROUP_MAP = new Map();
// 监听group的删除事件，如果group被删除要清理Map，避免内存泄漏
chrome.tabGroups.onRemoved.addListener((group) => {
  GROUP_MAP.forEach((groupId, mapKey, map) => {
    if (groupId === group.id) {
      map.delete(mapKey);
    }
  });
});

// 监听tab变更事件
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  chrome.storage.sync.get(Object.keys(DEFAULT_CONFIG), (config) => {
    userConfig = { ...DEFAULT_CONFIG, ...config };
    // 判断是否开启自动分组
    if (!userConfig.enableAutoGroup) {
      return;
    }

    // 如果不是http协议则ungroup掉
    if (!(tab.url && (tab.url.startsWith("http") || tab.url.startsWith("https")))) {
      // 如果用户手动拖拽tab到group中则ungroup会抛异常
      try {
        chrome.tabs.ungroup([tabId]);
      } catch (e) {
        console.error(e);
      }
    }

    const strategy = GROUP_STRATEGY_MAP.get(userConfig.groupStrategy);
    // 如果满足group的条件，进行group
    if (strategy.shloudGroup(changeInfo, tab)) {
      groupTabs(tab, strategy);
    }

    // 如果有tab从分组中移除，需要判断group的数量是否还满足数量，如果不满足ungroup
    if (changeInfo.groupId && changeInfo.groupId === -1) {
      strategy.querySameTabs(tab, userConfig).then((tabs) => {
        const tabIds = tabs.map((t) => t.id);
        // 如果tab数量不满足设置最小数量进行ungroup
        if (tabs.length > 0 && tabs.length < userConfig.groupTabNum) {
          chrome.tabs.ungroup(tabIds);
        }
      });
    }
  });
});

function groupTabs(tab, strategy) {
  strategy.querySameTabs(tab, userConfig).then((tabs) => {
    if (tabs.length === 0) {
      console.log("no same tab for:" + tab);
      return;
    }

    const tabIds = tabs.map((t) => t.id);
    // 如果tab数量不满足设置最小数量进行ungroup
    if (tabIds.length < userConfig.groupTabNum) {
      chrome.tabs.ungroup(tabIds);
      return;
    }
    const groupKey = strategy.getGroupKey(tab, userConfig);
    const groupTitle = strategy.getGroupTitle(tab, userConfig);
    if (groupKey) {
      ensureGroup({
        tabIds,
        windowId: tab.windowId,
        groupKey,
        groupTitle,
        strategy,
        colorTab: tab,
        activeTabId: tab.id,
      });
    }
  });
}

// 监听一键分组点击事件
chrome.runtime.onMessage.addListener((request) => {
  if (request.groupRightNow) {
    groupAllTabs();
  }
});

// 监听一键group快捷键
chrome.commands.onCommand.addListener((command) => {
  switch (command) {
    case "group_right_now": {
      groupAllTabs();
    }
  }
});

function groupAllTabs() {
  chrome.storage.sync.get(Object.keys(DEFAULT_CONFIG), (config) => {
    userConfig = { ...DEFAULT_CONFIG, ...config };
    chrome.tabs
      .query({ windowId: chrome.windows.WINDOW_ID_CURRENT, pinned: false })
      .then((tabs) => {
        const strategy = GROUP_STRATEGY_MAP.get(userConfig.groupStrategy);
        // 按groupKey分组，key为groupKey，value为{groupTitle, tabs}
        let tabGroups = {};
        tabs.forEach((tab) => {
          const groupKey = strategy.getGroupKey(tab, userConfig);
          const groupTitle = strategy.getGroupTitle(tab, userConfig);
          if (groupKey) {
            if (!tabGroups[groupKey]) {
              tabGroups[groupKey] = {
                groupTitle,
                tabs: [],
              };
            }
            tabGroups[groupKey].tabs.push(tab);
          }
        });
        // 调用chrome API 进行tabs分组
        for (const groupKey in tabGroups) {
          const groupedTabs = tabGroups[groupKey].tabs;
          const tabIds = groupedTabs.map((tab) => tab.id);
          if (groupedTabs.length >= userConfig.groupTabNum) {
            ensureGroup({
              tabIds,
              windowId: groupedTabs[0].windowId,
              groupKey,
              groupTitle: tabGroups[groupKey].groupTitle,
              strategy,
              colorTab: groupedTabs[0],
            });
          } else {
            chrome.tabs.ungroup(tabIds);
          }
        }
      });
  });
}

function ensureGroup({
  tabIds,
  windowId,
  groupKey,
  groupTitle,
  strategy,
  colorTab,
  activeTabId,
}) {
  const mapKey = getGroupMapKey(windowId, groupKey);
  const groupId = GROUP_MAP.get(mapKey);

  if (groupId !== undefined) {
    chrome.tabs
      .group({ tabIds, groupId })
      .then(() => {
        applyGroupUpdate(groupId, groupTitle, strategy, colorTab, activeTabId);
      })
      .catch(() => {
        GROUP_MAP.delete(mapKey);
        findOrCreateGroup({
          tabIds,
          windowId,
          mapKey,
          groupTitle,
          strategy,
          colorTab,
          activeTabId,
        });
      });
    return;
  }

  findOrCreateGroup({
    tabIds,
    windowId,
    mapKey,
    groupTitle,
    strategy,
    colorTab,
    activeTabId,
  });
}

function findOrCreateGroup({
  tabIds,
  windowId,
  mapKey,
  groupTitle,
  strategy,
  colorTab,
  activeTabId,
}) {
  if (userConfig.enableShowGroupTitle && groupTitle) {
    chrome.tabGroups
      .query({
        title: groupTitle,
        windowId,
      })
      .then((tabGroups) => {
        if (tabGroups && tabGroups.length > 0) {
          const groupId = tabGroups[0].id;
          GROUP_MAP.set(mapKey, groupId);
          chrome.tabs.group({ tabIds, groupId }).then(() => {
            applyGroupUpdate(groupId, groupTitle, strategy, colorTab, activeTabId);
          });
          return;
        }

        createGroup({
          tabIds,
          mapKey,
          groupTitle,
          strategy,
          colorTab,
          activeTabId,
        });
      });
    return;
  }

  createGroup({
    tabIds,
    mapKey,
    groupTitle,
    strategy,
    colorTab,
    activeTabId,
  });
}

function createGroup({
  tabIds,
  mapKey,
  groupTitle,
  strategy,
  colorTab,
  activeTabId,
}) {
  chrome.tabs.group({ tabIds }).then((groupId) => {
    GROUP_MAP.set(mapKey, groupId);
    applyGroupUpdate(groupId, groupTitle, strategy, colorTab, activeTabId);
  });
}

function applyGroupUpdate(groupId, groupTitle, strategy, colorTab, activeTabId) {
  const updateOptions = {};
  if (userConfig.enableShowGroupTitle && groupTitle) {
    updateOptions.title = groupTitle;
  }
  if (strategy.getGroupColor) {
    const color = strategy.getGroupColor(colorTab, userConfig);
    if (color) {
      updateOptions.color = color;
    }
  }
  if (Object.keys(updateOptions).length > 0) {
    chrome.tabGroups.update(groupId, updateOptions);
  }
  // 自动分组时，将组移到标签栏最右边，新标签移到组内最右边
  if (activeTabId) {
    chrome.tabGroups.move(groupId, { index: -1 });
    chrome.tabs.move(activeTabId, { index: -1 });
  }
}

function getGroupMapKey(windowId, groupKey) {
  return `${windowId}:${groupKey}`;
}

// function mergeSameTabs() {
//   chrome.tabs
//     .query({ windowId: chrome.windows.WINDOW_ID_CURRENT })
//     .then((tabs) => {
//       let tabGroups = {};
//       tabs.forEach((tab) => {
//         let key = tab.url;
//         if (key) {
//           key = key.split("#")[0];
//           if (!tabGroups[key]) {
//             tabGroups[key] = [tab];
//           } else {
//             chrome.tabs.remove(tab.id);
//           }
//         }
//       });
//     });
// }
