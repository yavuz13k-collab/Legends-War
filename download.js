const trailer=document.getElementById("trailer");
const image=trailer?.querySelector("img");
document.getElementById("trailer-play")?.addEventListener("click",()=>{trailer?.classList.remove("paused");if(image){const src=image.getAttribute("src");image.setAttribute("src","");requestAnimationFrame(()=>image.setAttribute("src",src));}});
document.getElementById("trailer-pause")?.addEventListener("click",()=>trailer?.classList.add("paused"));
document.getElementById("trailer-restart")?.addEventListener("click",()=>{trailer?.classList.remove("paused");if(image){const src=image.getAttribute("src");image.setAttribute("src","");requestAnimationFrame(()=>image.setAttribute("src",src));}});
