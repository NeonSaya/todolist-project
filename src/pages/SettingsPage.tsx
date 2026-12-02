import { AiConfigForm } from "@/components/settings/AiConfigForm";
import { TaskBackupPanel } from "@/components/settings/TaskBackupPanel";
import { AI_PROTOCOL_META, useAiConfig } from "@/lib/aiConfig";
import { Link } from "@tanstack/react-router";
import { Database, ShieldCheck, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const sections = [
  { section: undefined, label: "AI 设置", icon: Sparkles },
  { section: "backup", label: "任务备份", icon: Database },
] as const;

function AiSettings() {
  const { config, isConfigured } = useAiConfig();

  return (
    <>
      <div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          连接你自己的 OpenAI 或 Anthropic
          兼容服务，拾序会用它把粘贴的文字整理成任务。
        </p>
        <p
          data-ocid="settings.local_storage.badge"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          所有配置仅保存在本机
        </p>
      </div>

      <div
        data-ocid="settings.status.card"
        className="surface-card flex items-center gap-4 p-5"
      >
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={
                isConfigured
                  ? "h-2 w-2 rounded-full bg-success"
                  : "h-2 w-2 rounded-full bg-warning"
              }
              aria-hidden
            />
            <p className="text-sm font-medium text-foreground">
              {isConfigured ? "智能添加已就绪" : "尚未配置 API Key"}
            </p>
          </div>
          <p className="tabular mt-1 truncate font-mono text-xs text-muted-foreground">
            {AI_PROTOCOL_META[config.protocol].label} · {config.baseUrl} ·{" "}
            {config.model}
          </p>
        </div>
      </div>

      <AiConfigForm />
    </>
  );
}

export default function SettingsPage({ section }: { section?: "backup" }) {
  const reduce = useReducedMotion();

  return (
    <motion.section
      data-ocid="settings.page"
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 md:space-y-8"
    >
      <header className="space-y-4">
        <h1 className="text-3xl font-semibold text-foreground md:text-4xl">
          设置
        </h1>
        <nav
          aria-label="设置分类"
          className="flex w-fit max-w-full gap-1 rounded-xl border border-border bg-muted p-1"
        >
          {sections.map(({ section: target, label, icon: Icon }) => {
            const active = section === target;
            return (
              <Link
                key={label}
                to="/settings"
                search={{ section: target }}
                activeOptions={{ exact: true }}
                aria-current={active ? "page" : undefined}
                className={`focus-ring inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-smooth motion-safe:active:scale-[0.98] sm:px-4 ${
                  active
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      {section === "backup" ? <TaskBackupPanel /> : <AiSettings />}
    </motion.section>
  );
}
