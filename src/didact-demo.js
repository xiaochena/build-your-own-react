// createElement 用来构建虚拟 DOM 节点（Virtual DOM Object）
// - type：元素类型（如 "div"、"h1"）
// - props：属性对象（如 title、style 等）
// - children：子元素数组（可能是对象，也可能是纯文本）
// - 核心思路：把所有子元素统一处理成虚拟 DOM 结构（对象表示法）
function createElement(type, props, ...children) {
  return {
    type,
    props: {
      ...props,
      // 将文本节点也转成对象形式的虚拟节点，保持数据结构一致
      children: children.map((child) =>
        typeof child === "object" ? child : createTextElement(child)
      ),
    },
  };
}

// 专门创建文本节点的虚拟 DOM
// - 因为文本在 DOM 中也是一个节点，但没有标签
// - 这里统一用 type="TEXT_ELEMENT" 来表示纯文本节点
function createTextElement(text) {
  return {
    type: "TEXT_ELEMENT",
    props: {
      nodeValue: text, // 文本内容
      children: [], // 文本节点没有子元素
    },
  };
}

let nextUnitOfWork = null; // 下一个要处理的工作单元
let wipRoot = null; // fiber 树的根节点
let currentRoot = null; // 已经提交到 DOM 的 fiber 树
let deletions = null; // 需要删除的 fiber 节点
let wipFiber = null; // 当前正在工作的函数组件 fiber 节点
let hookIndex = null; // 当前正在处理的 hook 在 hooks 数组中的位置

function render(element, container) {
  wipRoot = {
    dom: container,
    props: {
      children: [element],
    },
    alternate: currentRoot,
  };

  deletions = [];
  nextUnitOfWork = wipRoot;
}

// 创建虚拟DOM
function createDom(fiber) {
  // 1、如果是文本节点，创建 TextNode，否则创建对应标签
  const dom =
    fiber.type == "TEXT_ELEMENT"
      ? document.createTextNode("")
      : document.createElement(fiber.type);

  // 2、初始化 DOM 节点
  updateDom(dom, {}, fiber.props);

  return dom;
}

// 工作循环函数，在空闲时间执行工作单元
// - deadline:当前帧的空闲时间信息
function workLoop(deadline) {
  // 标记是否应该让出控制权给浏览器
  let shouldYield = false;

  // 在有待处理工作且不需要让出控制权的情况下持续工作
  while (nextUnitOfWork && !shouldYield) {
    // 执行当前工作单元，并获取下一个要处理的工作单元
    nextUnitOfWork = performUnitOfWork(nextUnitOfWork);
    // 检查剩余时间是否少于1毫秒，如果是则应该让出控制权
    // 这样可以避免阻塞浏览器的其他任务（如用户交互、动画等）
    shouldYield = deadline.timeRemaining() < 1;
  }

  // 当没有下一个工作单元且有工作根节点时
  if (!nextUnitOfWork && wipRoot) {
    // 调用 commitRoot 提交 fiber 根节点、将fiber 转换成虚拟 Dom，挂载到页面
    commitRoot();
  }

  // 当前工作循环结束后，注册下一次空闲时的回调
  // 这样就能在下一个空闲时间继续处理剩余的工作
  requestIdleCallback(workLoop);
}

requestIdleCallback(workLoop);

// 提交 fiber 树的根节点、让 commitWork 递归地将 fiber 树中的每一个节点附加到实际的 DOM 中
function commitRoot() {
  deletions.forEach(commitWork);
  commitWork(wipRoot.child);
  // 保存以提交到 DOM 的 fiber 树
  currentRoot = wipRoot;
  // 提交完成后清空工作根节点
  wipRoot = null;
}

// 递归处理 fiber 节点
function commitWork(fiber) {
  if (!fiber) {
    return;
  }

  // 如果父 fiber 节点没有 dom (即为函数组件)
  // 则顺着 fiber 树往上找，直到找到一个有 dom 的父 fiber 节点。
  let domParentFiber = fiber.parent;
  while (!domParentFiber.dom) {
    domParentFiber = domParentFiber.parent;
  }

  const domParent = domParentFiber.dom;
  if (fiber.effectTag === "PLACEMENT" && fiber.dom != null) {
    // 如果 fiber 带有 PLACEMENT 效果标签，我们将 DOM 节点附加到父 fiber 的节点上
    domParent.appendChild(fiber.dom);
  } else if (fiber.effectTag === "UPDATE" && fiber.dom != null) {
    // 如果 fiber 带有 UPDATE 效果标签，我们更新 DOM 节点
    updateDom(fiber.dom, fiber.alternate.props, fiber.props);
  } else if (fiber.effectTag === "DELETION") {
    commitDeletion(fiber, domParent);
  }
  commitWork(fiber.child);
  commitWork(fiber.sibling);
}

// 如果当前 fiber 节点没有 dom (即为函数组件)
// 则需要往下找，直到找到一个有 DOM 节点的子fiber 节点。
function commitDeletion(fiber, domParent) {
  if (fiber.dom) {
    domParent.removeChild(fiber.dom);
  } else {
    commitDeletion(fiber.child, domParent);
  }
}

// isEvent 判断属性是否为名以 `"on"` 前缀开头的事件
const isEvent = (key) => key.startsWith("on");
// isProperty 判断属性是否为 children 且不是事件属性
const isProperty = (key) => key !== "children" && !isEvent(key);
// isNew 判断属性是否为新属性
const isNew = (prev, next) => (key) => prev[key] !== next[key];
// isGone 判断属性是否被删除
const isGone = (prev, next) => (key) => !(key in next);

// 处理 fiber 节点更新逻辑
function updateDom(dom, prevProps, nextProps) {
  // 移除旧的或更改的事件监听器
  Object.keys(prevProps)
    .filter(isEvent)
    .filter((key) => !(key in nextProps) || isNew(prevProps, nextProps)(key))
    .forEach((name) => {
      const eventType = name.toLowerCase().substring(2);
      dom.removeEventListener(eventType, prevProps[name]);
    });

  // 移除旧的属性
  Object.keys(prevProps)
    .filter(isProperty)
    .filter(isGone(prevProps, nextProps))
    .forEach((name) => {
      dom[name] = "";
    });

  // 设置新的或更改的属性
  Object.keys(nextProps)
    .filter(isProperty)
    .filter(isNew(prevProps, nextProps))
    .forEach((name) => {
      dom[name] = nextProps[name];
    });

  // 添加事件监听器
  Object.keys(nextProps)
    .filter(isEvent)
    .filter(isNew(prevProps, nextProps))
    .forEach((name) => {
      const eventType = name.toLowerCase().substring(2);
      dom.addEventListener(eventType, nextProps[name]);
    });
}

// 执行一个工作单元
// - fiber:当前的 fiber 节点
function performUnitOfWork(fiber) {
  // 判断 fiber 节点是否为函数组件对应不同的处理逻辑
  const isFunctionComponent = fiber.type instanceof Function;
  if (isFunctionComponent) {
    updateFunctionComponent(fiber);
  } else {
    updateHostComponent(fiber);
  }

  // 选择下一个工作单元
  // 如果当前 Fiber 节点有子节点，则返回子节点
  // 否则，向上遍历父节点，直到找到有兄弟节点的节点，并返回该兄弟节点
  if (fiber.child) {
    return fiber.child;
  }

  let nextFiber = fiber;
  while (nextFiber) {
    if (nextFiber.sibling) {
      return nextFiber.sibling;
    }
    nextFiber = nextFiber.parent;
  }
}

// 处理普通的fiber节点
function updateHostComponent(fiber) {
  // 如果当前 fiber 节点还没有对应的 DOM 节点，则创建一个
  if (!fiber.dom) {
    fiber.dom = createDom(fiber);
  }

  // 为元素的子节点创建对应的 fiber 结构
  const elements = fiber.props.children;
  reconcileChildren(fiber, elements);
}

// 处理函数组件对应的 fiber 节点
function updateFunctionComponent(fiber) {
  wipFiber = fiber;
  hookIndex = 0;
  wipFiber.hooks = [];
  const children = [fiber.type(fiber.props)];
  reconcileChildren(fiber, children);
}

function useState(initial) {
  // 1:从旧 Fiber 中获取当前 hook 对应的旧值（用以保留 state）
  const oldHook =
    wipFiber.alternate &&
    wipFiber.alternate.hooks &&
    wipFiber.alternate.hooks[hookIndex];

  // 2:创建新的 hook 实例，初始化 state（若旧 hook 存在，则复用旧 state）
  const hook = {
    state: oldHook ? oldHook.state : initial, // 当前状态值
    queue: [], // 将来的 setState 动作列表（action 队列）
  };

  // 3:将旧的 action 队列执行一遍，得到最终的 state（支持多次 setState 累积）
  const actions = oldHook ? oldHook.queue : [];
  actions.forEach((action) => {
    hook.state = action(hook.state); // action 是函数:上一个 state => 新 state
  });

  // 4:定义 setState，用于更新当前 hook 的状态
  const setState = (action) => {
    // 把新的更新 action 放入当前 hook 的 queue
    hook.queue.push(action);

    // 触发整个应用重新渲染:构建新的 Fiber 树根节点
    wipRoot = {
      dom: currentRoot.dom, // 当前根节点 DOM
      props: currentRoot.props, // 当前根节点 props（即 App）
      alternate: currentRoot, // 指向旧的 Fiber 树（用于 diff）
    };
    nextUnitOfWork = wipRoot; // 设置下一轮的第一个工作单元
    deletions = []; // 初始化删除节点数组
  };

  // 5:将当前 hook 添加进当前正在处理的 Fiber 节点
  wipFiber.hooks.push(hook);
  hookIndex++; // 为下一个 hook 做准备

  // 6:返回当前状态值和 setState 函数
  return [hook.state, setState];
}

// 协调子节点，对比新旧 Fiber 树并生成更新
function reconcileChildren(wipFiber, elements) {
  let index = 0;
  let prevSibling = null;
  let oldFiber = wipFiber.alternate && wipFiber.alternate.child;

  while (index < elements.length || oldFiber != null) {
    const element = elements[index];
    let newFiber = null;

    // 判断新旧元素是否为同一类型，用于决定如何处理这个节点。
    // 三个条件的检查：新旧元素存在、旧元素存在、且新旧元素的 element.type == oldFiber.type 类型相同
    const sameType = oldFiber && element && element.type == oldFiber.type;

    // 如果 element 有对应的 oldFiber 、且元素类型相同。复用旧元素。
    // 为 fiber 标记 effectTag 为 UPDATE 。
    if (sameType) {
      newFiber = {
        type: oldFiber.type,
        props: element.props,
        dom: oldFiber.dom,
        parent: wipFiber,
        alternate: oldFiber,
        effectTag: "UPDATE",
      };
    }

    // 如果 element 没有对应的 oldFiber、或元素类型不同。
    // 为 fiber 标记 effectTag 为 PLACEMENT 。
    if (element && !sameType) {
      newFiber = {
        type: element.type,
        props: element.props,
        dom: null,
        parent: wipFiber,
        alternate: null,
        effectTag: "PLACEMENT",
      };
    }

    // 如果 oldFiber 没有对应的 element 、或元素类型不同。
    // 为 oldFiber 标记 effectTag 为 DELETION 。
    if (oldFiber && !sameType) {
      oldFiber.effectTag = "DELETION";
      deletions.push(oldFiber);
    }

    // 移动 oldFiber 指针到下一个兄弟节点，用于下一轮循环的比较
    if (oldFiber) {
      oldFiber = oldFiber.sibling;
    }

    if (index === 0) {
      wipFiber.child = newFiber;
    } else if (element) {
      prevSibling.sibling = newFiber;
    }

    prevSibling = newFiber;
    index++;
  }
}

// Didact 对象：模拟 React 的 API 接口
const Didact = { createElement, render, useState };

// 告诉 JSX 编译器在创建元素时调用 Didact.createElement 而不是 React.createElement
/** @jsx Didact.createElement */
function Counter() {
  const [state, setState] = Didact.useState(1);
  return <h1 onClick={() => setState((c) => c + 1)}>Count: {state}</h1>;
}

const element = <Counter />;
const container = document.getElementById("didact-root");
Didact.render(element, container);
