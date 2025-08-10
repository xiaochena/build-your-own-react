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

function render(element, container) {
  wipRoot = {
    dom: container,
    props: {
      children: [element],
    },
  };

  nextUnitOfWork = wipRoot;
}

// 创建虚拟DOM
function createDom(fiber) {
  // 1、如果是文本节点，创建 TextNode，否则创建对应标签
  const dom =
    fiber.type == "TEXT_ELEMENT"
      ? document.createTextNode("")
      : document.createElement(fiber.type);

  // 2、获取元素的所有属性键，过滤出 DOM 属性(过滤掉 children )，然后设置到 DOM 元素上
  // 用于判断属性是否为 DOM 属性（排除 children ）
  const isProperty = (key) => key !== "children";
  Object.keys(fiber.props)
    .filter(isProperty)
    .forEach((name) => {
      // 将属性值赋给 DOM 元素
      dom[name] = fiber.props[name];
    });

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
  commitWork(wipRoot.child);
  // 提交完成后清空工作根节点
  wipRoot = null;
}

// 递归地将 fiber 树中的每一个节点附加到实际的 DOM 中
function commitWork(fiber) {
  if (!fiber) {
    return;
  }
  const domParent = fiber.parent.dom;
  domParent.appendChild(fiber.dom);
  commitWork(fiber.child);
  commitWork(fiber.sibling);
}

// 执行一个工作单元
// - fiber:当前的 fiber 节点
function performUnitOfWork(fiber) {
  // 1. 将当前 fiber 对应的元素添加到 `DOM` 中
  // 如果当前 fiber 节点还没有对应的 DOM 节点，则创建一个
  if (!fiber.dom) {
    fiber.dom = createDom(fiber);
  }

  // 如果当前 fiber 节点有父节点，将当前节点的 DOM 添加到父节点的 DOM 中
  // 这样就构建了实际的 DOM 树结构
  // if (fiber.parent) {
  //   fiber.parent.dom.appendChild(fiber.dom);
  // }

  // 2. 为元素的子节点创建对应的 fiber 结构
  // 创建 fiber 子节点
  const elements = fiber.props.children;
  let index = 0;
  let prevSibling = null;

  while (index < elements.length) {
    const element = elements[index];

    const newFiber = {
      type: element.type,
      props: element.props,
      parent: fiber,
      dom: null,
    };

    // 将其添加到 fiber 树中
    // 根据是否是第一个子节点，将其设置为子节点或兄弟节点
    // 注意：这里构建的是单向链表，而不是树结构
    if (index === 0) {
      fiber.child = newFiber;
    } else {
      prevSibling.sibling = newFiber;
    }

    prevSibling = newFiber;
    index++;
  }

  // 3.选择下一个工作单元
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

// Didact 对象：模拟 React 的 API 接口
const Didact = { createElement, render };

// 告诉 JSX 编译器在创建元素时调用 Didact.createElement 而不是 React.createElement
/** @jsx Didact.createElement */
const element = (
  <div title="demo">
    <h1>
      <p>Hello World</p>
      <a>link</a>
    </h1>
    <h2>from Didact</h2>
  </div>
);

const container = document.getElementById("didact-root");

// 启动渲染：虚拟 DOM → 真实 DOM → 挂载到页面
Didact.render(element, container);
