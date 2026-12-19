(function () {
  'use strict';
  var PW = window.PW;

  PW.mountAppearance(document.getElementById('appearanceHost'));

  document.getElementById('btnHello').addEventListener('click', function () {
    PW.toast('外壳已就绪：提示层、配色与记忆都能直接用');
  });
  document.getElementById('btnKey').addEventListener('click', function () {
    PW.toast('右上角按钮切换白天 / 黑夜 / 自动；配色用 PW.setScheme()');
  });

  PW.bootPage();
})();
