import {
  applyTaskMove,
  type DayChecks,
  editTask,
  itemCheckKey,
  moveTaskTo,
  removeTaskGroupIn,
  removeTaskIn,
  type Task,
  type TaskGroup,
  taskGroupList,
  type TaskPatchInput,
} from '@app/shared';
import { api } from '@/lib/api';
import { moved, named, type Deps } from './shared';

/** The checklist: tasks, their groups, ticks and notes. */
export function checklistMutations(deps: Deps) {
  const { edit, send, data } = deps;
  // Old data (and tests) may have no groups yet: start from the default one
  const taskGroups = named<TaskGroup>(
    deps,
    '/task-groups',
    'taskGroups',
    (d) => (d.taskGroups = taskGroupList(d.taskGroups)),
  );
  return {
    addTask: async (name: string, description: string, from: string, group?: string) => {
      const task = await send(() => api.post<Task>('/tasks', { name, description, from, group }));
      if (task) edit('tasks', (d) => void d.tasks.push(task));
      return task;
    },
    updateTask: (id: string, { from, ...patch }: TaskPatchInput) => {
      edit('tasks', (d) => {
        d.tasks = d.tasks.map((t) => (t.id === id ? editTask(t, from, patch) : t));
      });
      void send(() => api.patch(`/tasks/${id}`, { from, ...patch }));
    },
    removeTask: (id: string, from: string) => {
      edit(['tasks', 'checks'], (d) => void removeTaskIn(d, id, from));
      void send(() => api.delete(`/tasks/${id}/${from}`));
    },
    moveTask: (id: string, group: string, to: number, date: string) => {
      const move = moveTaskTo(data.tasks, data.taskGroups, id, group, to, date);
      if (!move) return;
      edit('tasks', (d) => applyTaskMove(d, id, move));
      void send(() => api.put('/tasks/order', { ids: move.ids, move: { id, group } }));
    },
    addTaskGroup: taskGroups.add,
    renameTaskGroup: taskGroups.rename,
    removeTaskGroup: (id: string) => {
      edit(['tasks', 'taskGroups'], (d) => void removeTaskGroupIn(d, id));
      void send(() => api.delete(`/task-groups/${id}`));
    },
    moveTaskGroup: (from: number, to: number) => {
      const list = moved(taskGroupList(data.taskGroups), from, to);
      if (!list) return;
      edit('taskGroups', (d) => void (d.taskGroups = list));
      void send(() => api.put('/task-groups/order', { ids: list.map((g) => g.id) }));
    },
    setDone: (date: string, taskId: string, done: boolean, item?: string) => {
      const key = item ? itemCheckKey(taskId, item) : taskId;
      edit('checks', (d) => {
        const day = (d.checks[date] ??= {});
        if (done) day[key] = new Date().toISOString();
        else delete day[key];
      });
      void send(async () => {
        // The response includes what others ticked meanwhile, with the server's times
        const day = await api.put<DayChecks>(`/checks/${date}/${taskId}`, { done, item });
        edit('checks', (d) => void (d.checks[date] = day));
      });
    },
    setNote: (date: string, text: string) => {
      edit('notes', (d) => {
        if (text.trim()) d.notes[date] = text;
        else delete d.notes[date];
      });
      void send(() => api.put(`/notes/${date}`, { text }));
    },
  };
}
