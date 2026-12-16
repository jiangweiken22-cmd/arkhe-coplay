import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <div className="grid min-h-[70vh] place-items-center px-6 py-16 text-center"><div><p className="mono text-[11px] tracking-[.2em] text-[#ee9833]">404 / LOST IN PLAY</p><h1 className="display-title mt-6 text-7xl sm:text-8xl">这一局，<br />没有地图。</h1><p className="mx-auto mt-6 max-w-md text-sm leading-7 text-neutral-500">你访问的页面不存在、已移动，或作品尚未公开。回到发现页，还有很多能直接体验的游戏与应用。</p><div className="mt-8 flex flex-wrap justify-center gap-3"><Button asChild><Link to="/discover"><Compass />发现作品</Link></Button><Button asChild variant="outline"><Link to="/"><ArrowLeft />回到首页</Link></Button></div></div></div>;
}
