(function () {
  const boot = document.getElementById("boot-screen");
  const bar = boot.querySelector(".boot-progress-bar");
  let p = 0;
  const timer = setInterval(() => {
    p += Math.random() * 18 + 6;
    if (p >= 100) { p = 100; clearInterval(timer); finish(); }
    bar.style.width = p + "%";
  }, 180);

  function finish() {
    setTimeout(() => {
      OS.boot();
      boot.classList.add("done");
      setTimeout(() => (boot.style.display = "none"), 900);
    }, 350);
  }
})();
