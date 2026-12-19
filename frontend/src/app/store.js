import { configureStore, createListenerMiddleware } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { apiSlice } from "./api/apiSlice";
import authReducer, {
  logOut,
} from "@/features/auth/store/authSlice";
import brandingReducer from "@/features/settings/store/brandingSlice";
import "./registerApiSlices";

const listenerMiddleware = createListenerMiddleware();

// Clear the cache on logout only: a refreshed session keeps its pages loaded.
listenerMiddleware.startListening({
  matcher: logOut.match,
  effect: (_action, api) => {
    api.dispatch(apiSlice.util.resetApiState());
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    branding: brandingReducer,
    [apiSlice.reducerPath]: apiSlice.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .prepend(listenerMiddleware.middleware)
      .concat(apiSlice.middleware),
  devTools: import.meta.env.DEV,
});

setupListeners(store.dispatch);
