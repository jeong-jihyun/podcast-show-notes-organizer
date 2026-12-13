import { requireUser } from "@/lib/auth";
import { getTemplate } from "@/lib/draft";
import { PageTitle } from "@/components/Shell";
import TemplateForm from "./TemplateForm";

export default async function TemplatePage() {
  const user = await requireUser();
  const tpl = await getTemplate(user.id);
  return (
    <div style={{ maxWidth: 760 }}>
      <PageTitle title="발행용 서식" back="/publish" />
      <p className="muted small" style={{ margin: "-8px 0 12px" }}>모든 회차의 발행용 텍스트에 함께 쓰여요</p>
      <TemplateForm initial={tpl} />
    </div>
  );
}
