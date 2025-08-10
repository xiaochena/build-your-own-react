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

// render 用来把虚拟 DOM 转换成真实 DOM 并挂载到页面
// - element：虚拟 DOM 节点
// - container：真实 DOM 容器
// - 核心思路：递归遍历虚拟 DOM 树 → 创建真实 DOM → 挂载到父节点
function render(element, container) {
  // 1、如果是文本节点，创建 TextNode，否则创建对应标签
  const dom =
    element.type == "TEXT_ELEMENT"
      ? document.createTextNode("")
      : document.createElement(element.type);

  // 2、获取元素的所有属性键，过滤出 DOM 属性(过滤掉 children )，然后设置到 DOM 元素上
  // 用于判断属性是否为 DOM 属性（排除 children ）
  const isProperty = (key) => key !== "children";
  Object.keys(element.props)
    .filter(isProperty)
    .forEach((name) => {
      // 将属性值赋给 DOM 元素
      dom[name] = element.props[name];
    });

  // 3、递归地渲染子元素
  element.props.children.forEach((child) => render(child, dom));

  // 4、将渲染后的元素附加到容器
  container.appendChild(dom);
}

// Didact 对象：模拟 React 的 API 接口
const Didact = { createElement, render };

// 告诉 JSX 编译器在创建元素时调用 Didact.createElement 而不是 React.createElement
/** @jsx Didact.createElement */
const element = (
  <div title="demo">
    <h1>Hello World</h1>
    <h2>from Didact</h2>
  </div>
);

const container = document.getElementById("didact-root");

// 启动渲染：虚拟 DOM → 真实 DOM → 挂载到页面
Didact.render(element, container);
