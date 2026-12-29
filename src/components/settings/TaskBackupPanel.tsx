import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useListTasks, useRestoreTaskBackup } from "@/hooks/useQueries";
import {
  type TaskBackup,
  parseTaskBackup,
  serializeTaskBackup,
} from "@/lib/taskBackup";
import { BackupConflictError } from "@/lib/taskStore/types";
import { todayString } from "@/lib/tasks";
import type { Task } from "@/types";
import { useNavigate } from "@tanstack/react-router";
import { Database, Download, FileJson, Loader2, Upload } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";

interface BackupSelection {
  name: string;
  backup: TaskBackup;
  expectedTasks: readonly Task[];
}

const backupDateFormat = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeStyle: "short",
});

function downloadBackup(tasks: readonly Task[]) {
  const file = new Blob([serializeTaskBackup(tasks)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `拾序任务备份-${todayString()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaskBackupPanel() {
  const { data: list, isError, isFetching, refetch } = useListTasks();
  const restore = useRestoreTaskBackup();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<"export" | "read" | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [selection, setSelection] = useState<BackupSelection | null>(null);

  async function handleDownload() {
    setPending("export");
    try {
      const { data: latest } = await refetch({ throwOnError: true });
      if (!latest?.canBackUp) throw new Error("无法读取本地任务清单");
      downloadBackup(latest.tasks);
      toast.success("备份已生成", {
        description: `共 ${latest.tasks.length} 项任务`,
      });
    } catch (error) {
      toast.error("备份失败", {
        description: error instanceof Error ? error.message : "请稍后重试",
      });
    } finally {
      setPending(null);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const { files } = event.currentTarget;
    const file = files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setFileError(null);
    setPending("read");
    try {
      const backup = parseTaskBackup(await file.text());
      const { data: latest } = await refetch({ throwOnError: true });
      if (!latest?.canBackUp) throw new Error("无法读取本地任务清单");
      restore.reset();
      // A background refetch must not silently approve a different list.
      setSelection({ name: file.name, backup, expectedTasks: latest.tasks });
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "无法读取备份文件");
    } finally {
      setPending(null);
    }
  }

  if (!list) {
    return (
      <div className="surface-card space-y-3 p-5" aria-live="polite">
        <p className="text-sm text-muted-foreground">
          {isError ? "暂时无法读取任务清单" : "正在读取任务清单…"}
        </p>
        {isError && (
          <Button
            variant="outline"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            重新加载
          </Button>
        )}
      </div>
    );
  }

  if (!list.canBackUp) {
    return (
      <section className="surface-card p-5 sm:p-6">
        <h2 className="text-lg font-semibold">共享任务清单</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          当前清单保存在配置的 ICP 后端。任务备份适用于本地网页版和桌面版。
        </p>
      </section>
    );
  }

  const { tasks } = list;
  const completed = tasks.filter((task) => task.completed).length;
  const incoming = selection?.backup.tasks.length ?? 0;
  const incomingRepeats =
    selection?.backup.tasks.filter((task) => task.repeat).length ?? 0;
  const incomingSteps =
    selection?.backup.tasks.reduce(
      (count, task) => count + (task.steps?.length ?? 0),
      0,
    ) ?? 0;

  function confirmRestore() {
    if (!selection || restore.isPending) return;
    restore.mutate(
      { tasks: selection.backup.tasks, expectedTasks: selection.expectedTasks },
      {
        onError: (error) => {
          if (error instanceof BackupConflictError) {
            setSelection({ ...selection, expectedTasks: error.currentTasks });
          }
        },
        onSuccess: () => {
          setSelection(null);
          toast.success(`已恢复 ${incoming} 项任务`, {
            action: {
              label: "查看任务",
              onClick: () =>
                void navigate({ to: "/", search: { view: "all" } }),
            },
          });
        },
      },
    );
  }

  return (
    <section
      data-ocid="settings.backup.panel"
      aria-labelledby="task-backup-title"
    >
      <div className="surface-card">
        <div className="grid gap-4 border-b border-border p-4 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex items-start gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Database className="size-5" aria-hidden />
            </span>
            <div>
              <h2
                id="task-backup-title"
                className="text-lg font-semibold text-foreground"
              >
                本地任务清单
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                备份可以在本地网页版和桌面版之间恢复。
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4 lg:min-w-52 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div>
              <dt className="text-xs text-muted-foreground">任务总数</dt>
              <dd className="tabular mt-1 font-display text-2xl font-semibold leading-none">
                {tasks.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">已完成</dt>
              <dd className="tabular mt-1 font-display text-2xl font-semibold leading-none text-primary">
                {completed}
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid divide-y divide-border xl:grid-cols-2 xl:divide-x xl:divide-y-0">
          <div className="flex flex-col items-start p-4 sm:p-6">
            <h3 className="text-base font-semibold text-foreground">
              导出备份
            </h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">
              下载 JSON
              文件，保存任务日期、优先级、备注、步骤进度、重复规则和完成记录。
              {tasks.some((task) => task.steps?.length)
                ? "含步骤的备份需使用拾序 v0.7.0 或更高版本恢复。"
                : tasks.some((task) => task.repeat) &&
                  "含重复任务的备份需使用拾序 v0.6.0 或更高版本恢复。"}
            </p>
            <Button
              type="button"
              disabled={pending !== null}
              onClick={() => void handleDownload()}
              className="mt-4 h-11 w-full sm:w-auto"
            >
              {pending === "export" ? (
                <Loader2
                  className="size-4 motion-safe:animate-spin"
                  aria-hidden
                />
              ) : (
                <Download className="size-4" aria-hidden />
              )}
              下载备份
            </Button>
          </div>
          <div className="flex flex-col items-start p-4 sm:p-6">
            <h3 className="text-base font-semibold text-foreground">
              恢复备份
            </h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">
              选取拾序备份，核对清单后替换当前任务。
            </p>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              data-ocid="settings.backup.file.input"
              hidden
              onChange={handleFile}
            />
            <Button
              ref={chooseButton}
              type="button"
              variant="outline"
              disabled={pending !== null}
              onClick={() => fileInput.current?.click()}
              className="mt-4 h-11 w-full sm:w-auto"
            >
              {pending === "read" ? (
                <Loader2
                  className="size-4 motion-safe:animate-spin"
                  aria-hidden
                />
              ) : (
                <Upload className="size-4" aria-hidden />
              )}
              选择备份文件
            </Button>
            {fileError && (
              <p className="mt-2 text-sm text-destructive" role="alert">
                {fileError}
              </p>
            )}
          </div>
        </div>
      </div>
      <AlertDialog
        open={selection !== null}
        onOpenChange={(open) => {
          if (!open && !restore.isPending) setSelection(null);
        }}
      >
        <AlertDialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border-border bg-popover p-4 shadow-float sm:p-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            chooseButton.current?.focus();
          }}
        >
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="font-display text-xl font-semibold">
              恢复这份备份？
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              将用备份中的 {incoming} 项任务替换当前的{" "}
              {selection?.expectedTasks.length ?? tasks.length} 项任务。
              可以先取消并下载当前清单的备份。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {selection && (
            <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/60 p-3">
              <FileJson
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden
              />
              <div className="min-w-0">
                <p className="break-all text-sm font-semibold text-foreground">
                  {selection.name}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  <time dateTime={selection.backup.exportedAt}>
                    {backupDateFormat.format(
                      new Date(selection.backup.exportedAt),
                    )}
                  </time>
                  {" · "}
                  {
                    selection.backup.tasks.filter((task) => task.completed)
                      .length
                  }{" "}
                  项已完成
                  {incomingRepeats > 0 && ` · ${incomingRepeats} 项重复任务`}
                  {incomingSteps > 0 && ` · ${incomingSteps} 个步骤`}
                </p>
              </div>
            </div>
          )}
          {restore.error && (
            <p role="alert" className="text-sm text-destructive">
              {restore.error.message || "恢复失败，请稍后重试"}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11" disabled={restore.isPending}>
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="h-11"
              disabled={restore.isPending}
              onClick={confirmRestore}
            >
              {restore.isPending && (
                <Loader2
                  className="size-4 motion-safe:animate-spin"
                  aria-hidden
                />
              )}
              替换并恢复
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
