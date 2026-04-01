import express from "express";
import apiRouter from "./routes";

const app = express();
app.use(express.json());

app.use("/api", apiRouter);

app.listen(3000, () => {
  console.log("Server running on port 3000");
});

export default app;
