const trailer=document.getElementById("trailer");
const animation=trailer?.querySelector("svg");
const play=()=>{
  trailer?.classList.remove("paused");
  try{animation?.unpauseAnimations();}catch{}
};
const pause=()=>{
  trailer?.classList.add("paused");
  try{animation?.pauseAnimations();}catch{}
};
const restart=()=>{
  trailer?.classList.remove("paused");
  try{animation?.setCurrentTime(0);animation?.unpauseAnimations();}catch{}
};
document.getElementById("trailer-play")?.addEventListener("click",play);
document.getElementById("trailer-pause")?.addEventListener("click",pause);
document.getElementById("trailer-restart")?.addEventListener("click",restart);
