const element = {
  type: "h1",
  props: {
    title: "foo",
    children: "Hello React",
  },
};

const container = document.getElementById("root");

// // 创建一个 DOM ，类型为 "element.type"
const node = document.createElement(element.type);
node["title"] = element.props.title;

// 创建一个文本节点，内容为 "element.props.children"
const text = document.createTextNode("");
text["nodeValue"] = element.props.children;

node.appendChild(text);
container.appendChild(node);
