
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";

type ActivityUser = {
    id: string;
    name: string;
    avatar: string | null;
} | null;

type TaskActivity = {
    id: string;
    action: string;
    details: Record<string, unknown>;
    createdAt: string;
    user: ActivityUser;
};

type ActivityResponse = {
    data: TaskActivity[];
    meta: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
    };
};

function formatTime(date: string) {
    const seconds = Math.max(
        0,
        Math.floor((Date.now() - new Date(date).getTime()) / 1000),
    );

    if (seconds < 60) return "Just now";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;

    return new Date(date).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function readableValue(value: unknown): string {
    if (value === null || value === undefined || value === "") {
        return "None";
    }

    if (typeof value === "string") {
        return value.replaceAll("_", " ");
    }

    if (typeof value === "number" || typeof value === "boolean") {
        return String(value);
    }

    return "";
}

function getActivityText(activity: TaskActivity) {
    const details = activity.details ?? {};

    switch (activity.action) {
        case "TASK_CREATED":
            return {
                title: "created this task",
                detail: typeof details.title === "string" ? details.title : null,
            };

        case "TASK_UPDATED": {
            const changes = details.changes;

            if (changes && typeof changes === "object") {
                const fields = Object.keys(changes as Record<string, unknown>)
                    .map((field) => field.replace(/([A-Z])/g, " $1").toLowerCase());

                return {
                    title: "updated task details",
                    detail: fields.length ? `Changed ${fields.join(", ")}` : null,
                };
            }

            return { title: "updated task details", detail: null };
        }

        case "STATUS_CHANGED":
            return {
                title: "changed the status",
                detail: `${readableValue(details.oldValue)} → ${readableValue(details.newValue)}`,
            };

        case "PRIORITY_CHANGED":
            return {
                title: "changed the priority",
                detail: `${readableValue(details.oldValue)} → ${readableValue(details.newValue)}`,
            };

        case "ASSIGNEE_CHANGED":
            return {
                title: "changed the assignee",
                detail: details.newAssigneeName
                    ? `Assigned to ${readableValue(details.newAssigneeName)}`
                    : null,
            };

        case "DUE_DATE_CHANGED":
            return {
                title: "changed the due date",
                detail: `${readableValue(details.oldValue)} → ${readableValue(details.newValue)}`,
            };

        case "SUBTASK_CREATED":
            return {
                title: "created a subtask",
                detail: typeof details.title === "string" ? details.title : null,
            };

        case "SUBTASK_UPDATED":
            return { title: "updated a subtask", detail: null };

        case "SUBTASK_DELETED":
            return { title: "deleted a subtask", detail: null };

        case "COMMENT_ADDED":
            return { title: "added a comment", detail: null };

        case "MEMBER_ADDED":
            return {
                title: "added a member",
                detail: typeof details.memberName === "string"
                    ? details.memberName
                    : null,
            };

        case "MEMBER_REMOVED":
            return {
                title: "removed a member",
                detail: typeof details.memberName === "string"
                    ? details.memberName
                    : null,
            };

        case "LABEL_CHANGED":
            return { title: "changed task labels", detail: null };

        default:
            return {
                title: activity.action.toLowerCase().replaceAll("_", " "),
                detail: null,
            };
    }
}

function ActivityAvatar({ user }: { user: ActivityUser }) {
    if (user?.avatar) {
        return (
            <img
                src={user.avatar}
                alt={user.name}
                className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
        );
    }

    return (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-muted text-xs font-medium text-primary">
            {user?.name?.charAt(0).toUpperCase() ?? "?"}
        </div>
    );
}

export default function ActivityFeed({
    taskId,
    enabled,
}: {
    taskId: string;
    enabled: boolean;
}) {
    const [activities, setActivities] = useState<TaskActivity[]>([]);
    const [page, setPage] = useState(1);
    const [hasNextPage, setHasNextPage] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const scrollRef = useRef<HTMLDivElement>(null);
    const loadingRef = useRef(false);

    const loadActivities = useCallback(
        async (requestedPage: number, reset = false) => {
            if (!taskId || loadingRef.current) return;

            loadingRef.current = true;
            setIsLoading(true);
            setError("");

            try {
                const response = await apiRequest<ActivityResponse>(
                    `/tasks/${taskId}/activities?page=${requestedPage}&limit=10`,
                );

                if (response.status < 200 || response.status >= 300) {
                    throw new Error("Unable to load activity updates");
                }

                const result = response.data;

                setActivities((current) =>
                    reset ? result.data : [...current, ...result.data],
                );
                setPage(result.meta.page);
                setHasNextPage(result.meta.hasNextPage);
            } catch {
                setError("Could not load activity updates.");
            } finally {
                loadingRef.current = false;
                setIsLoading(false);
            }
        },
        [taskId],
    );

    useEffect(() => {
        if (!enabled) return;

        setActivities([]);
        setPage(1);
        setHasNextPage(false);
        setError("");

        void loadActivities(1, true);
    }, [enabled, loadActivities]);

    const handleScroll = () => {
        const container = scrollRef.current;

        if (!container || isLoading || !hasNextPage) return;

        const remaining =
            container.scrollHeight -
            container.scrollTop -
            container.clientHeight;

        if (remaining < 80) {
            void loadActivities(page + 1);
        }
    };

    if (activities.length === 0 && isLoading) {
        return (
            <p className="py-5 text-center text-xs text-foreground-secondary">
                Loading updates...
            </p>
        );
    }

    if (activities.length === 0 && error) {
        return (
            <div className="py-5 text-center">
                <p className="text-xs text-red-500">{error}</p>
                <button
                    type="button"
                    onClick={() => void loadActivities(1, true)}
                    className="mt-2 text-xs text-primary hover:underline"
                >
                    Try again
                </button>
            </div>
        );
    }

    if (activities.length === 0) {
        return (
            <p className="py-5 text-center text-xs text-foreground-secondary">
                No updates yet.
            </p>
        );
    }

    return (
        <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="mt-4 max-h-80 space-y-4 overflow-y-auto pr-1"
        >
            {activities.map((activity) => {
                const text = getActivityText(activity);

                return (
                    <div key={activity.id} className="flex gap-3">
                        <ActivityAvatar user={activity.user} />

                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-sm font-medium text-foreground">
                                    {activity.user?.name ?? "Deleted user"}
                                </span>

                                <span className="text-xs text-foreground-secondary">
                                    {text.title}
                                </span>
                            </div>

                            {text.detail && (
                                <p className="mt-1 wrap-break-word text-xs text-foreground-secondary">
                                    {text.detail}
                                </p>
                            )}

                            <p className="mt-1 text-[10px] text-foreground-secondary">
                                {formatTime(activity.createdAt)}
                            </p>
                        </div>
                    </div>
                );
            })}

            {isLoading && (
                <p className="py-2 text-center text-xs text-foreground-secondary">
                    Loading more...
                </p>
            )}

            {error && (
                <button
                    type="button"
                    onClick={() => void loadActivities(page + 1)}
                    className="w-full py-2 text-xs text-red-500 hover:underline"
                >
                    Could not load more updates. Retry
                </button>
            )}

            {!hasNextPage && (
                <p className="py-2 text-center text-[10px] text-foreground-secondary">
                    You're all caught up
                </p>
            )}
        </div>
    );
}
