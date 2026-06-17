import { create } from "zustand";

interface AppState {
  sidebarOpen: boolean;
  liteMode: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setLiteMode: (lite: boolean) => void;
}

export const useAppStore = create<AppState>()((set) => ({
  sidebarOpen: true,
  liteMode: false,

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),
  setLiteMode: (lite: boolean) => set({ liteMode: lite }),
}));
