import React from "react";
import ReactDOM from "react-dom";

const element = (
  <div title="demo">
    <h1>Hello World</h1>
    <h2>from React</h2>
  </div>
);

console.log(element, "React");

const container = document.getElementById("react-root");
ReactDOM.render(element, container);
