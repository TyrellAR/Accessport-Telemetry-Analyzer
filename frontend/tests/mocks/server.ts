import { setupServer } from "msw/node";

export const API_URL = "http://localhost:8000/api";

export const server = setupServer();
