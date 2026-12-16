import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { LOGIN_PATH } from "@/const";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CreateThreadDialog({
  targetType,
  targetId,
  targetTitle,
  onCreated,
}: {
  targetType: "game";
  targetId: number;
  targetTitle: string;
  onCreated?: (id: number) => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const create = trpc.interaction.create.useMutation({
    onSuccess: async (result) => {
      toast.success("话题已发布，首次提问积分已按规则入账");
      setOpen(false);
      setTitle("");
      setBody("");
      await utils.interaction.invalidate();
      onCreated?.(result.id);
    },
    onError: (error) => toast.error(error.message),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!user) {
      setOpen(false);
      navigate(LOGIN_PATH);
      return;
    }
    create.mutate({ targetType, targetId, title, body });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className="rounded-[10px] bg-[#D96B27] text-white hover:bg-[#C25B1B]"
          onClick={() => {
            if (!user) navigate(LOGIN_PATH);
          }}
        >
          <MessageSquarePlus />
          发起新话题
        </Button>
      </DialogTrigger>
      <DialogContent
        data-surface="paper"
        className="rounded-[14px] border-[#E3DDD3] bg-[#FFFFFF] text-[#16161A] sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle className="text-2xl text-[#16161A]">和创作者说点具体的</DialogTitle>
          <DialogDescription className="text-[#55565E]">
            话题与回复公开展示在《{targetTitle}》的互动页，请勿留下手机号或隐私信息。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div>
            <Label htmlFor={`thread-title-${targetId}`}>话题标题</Label>
            <Input
              id={`thread-title-${targetId}`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={4}
              maxLength={140}
              required
              placeholder="例如：第三关的判定规则可以调整吗？"
              className="mt-2 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
            />
          </div>
          <div>
            <Label htmlFor={`thread-body-${targetId}`}>问题或反馈</Label>
            <Textarea
              id={`thread-body-${targetId}`}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              minLength={10}
              maxLength={5000}
              required
              placeholder="描述你的真实体验、复现步骤或合作问题，至少 10 个字。"
              className="mt-2 min-h-36 rounded-[8px] border-[#C9C2B6] bg-[#FAF7F2]"
            />
          </div>
          <div className="flex justify-end border-t border-[#E3DDD3] pt-5">
            <Button
              type="submit"
              className="bg-[#D96B27] text-white hover:bg-[#C25B1B]"
              disabled={title.trim().length < 4 || body.trim().length < 10 || create.isPending}
            >
              {create.isPending ? "正在发布" : "公开话题并通知创作者"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
