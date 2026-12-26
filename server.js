
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const app = express();

const PORT = 3000;
const HOST = "127.0.0.1";
const WORKSPACE = path.join(__dirname, "workspace");
const CLAUDE_PATH = path.join(require("os").homedir(), ".local", "bin", "claude.exe");
const AI_MODEL = "deepseek-v4.1-flash";
const MAX_EXECUTION_TIME = 30000;
const MAX_DEBUG_ATTEMPTS = 3;

const RESPONSE_RULES = `
STRICT OUTPUT RULES:

1. No unnecessary comments in code.
2. Output complete, working code.
3. Do not write introductions.
4. Do not add unnecessary explanations.
5. Do not use Markdown bold formatting.
6. Use normal, conventional input methods.
7. Do not use unusual input wrappers or unnecessary libraries.
8. Use simple, natural variable and function names.
9. Avoid unnecessarily elaborate abstractions.
10. Follow normal language conventions.
11. Do not change problem requirements.
12. Follow the requested output format exactly.
`;

if (!fs.existsSync(WORKSPACE)) {
    fs.mkdirSync(WORKSPACE, { recursive: true });
}

app.use(cors());
app.use(express.json({ limit: "2mb" }));

function getRelativeTime(date) {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return `${seconds}s ago`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} days ago`;

    const months = Math.floor(days / 30);
    if (months < 12) return `${months} months ago`;

    return `${Math.floor(days / 365)} years ago`;
}

function isInsideWorkspace(target) {
    const relative = path.relative(WORKSPACE, target);

    return (
        relative !== "" &&
        !relative.startsWith("..") &&
        !path.isAbsolute(relative)
    );
}

function resolveFile(filename) {
    if (typeof filename !== "string" || !filename.trim()) {
        throw new Error("A filename is required");
    }

    const target = path.resolve(WORKSPACE, filename);

    if (!isInsideWorkspace(target)) {
        throw new Error("Access outside workspace is not allowed");
    }

    if (!fs.existsSync(target)) {
        throw new Error("File does not exist");
    }

    const realPath = fs.realpathSync(target);

    if (!isInsideWorkspace(realPath)) {
        throw new Error("Access outside workspace is not allowed");
    }

    if (!fs.statSync(realPath).isFile()) {
        throw new Error("The requested path is not a file");
    }

    return realPath;
}

function getWorkspaceFiles() {
    return fs.readdirSync(WORKSPACE).map(name => {
        const fullPath = path.join(WORKSPACE, name);
        const stat = fs.statSync(fullPath);

        return {
            name,
            type: stat.isDirectory() ? "directory" : "file",
            size: stat.isDirectory() ? null : stat.size,
            modified: getRelativeTime(stat.mtime)
        };
    });
}

function askClaude(prompt, allowTools = false) {
    return new Promise((resolve, reject) => {
        const args = [
            "-p",
            prompt,
            "--model",
            AI_MODEL,
            "--output-format",
            "text"
        ];

        if (allowTools) {
            args.push(
                "--allowedTools",
                "Read",
                "Write",
                "Edit",
                "Glob",
                "Grep"
            );
        } else {
            args.push("--tools", "");
        }

        const child = spawn(CLAUDE_PATH, args, {
            cwd: WORKSPACE,
            windowsHide: true,
            env: process.env
        });

        let stdout = "";
        let stderr = "";
        let settled = false;

        const timeout = setTimeout(() => {
            if (settled) return;

            settled = true;
            child.kill();

            reject(new Error("Claude request timed out"));
        }, 180000);

        child.stdout.on("data", data => {
            stdout += data.toString();
        });

        child.stderr.on("data", data => {
            stderr += data.toString();
        });

        child.on("error", error => {
            if (settled) return;

            settled = true;
            clearTimeout(timeout);
            reject(error);
        });

        child.on("close", code => {
            if (settled) return;

            settled = true;
            clearTimeout(timeout);

            const answer = String(stdout).trim();

            if (code !== 0) {
                reject(new Error(
                    String(stderr).trim() ||
                    answer ||
                    `Claude exited with code ${code}`
                ));
                return;
            }

            if (!answer) {
                reject(new Error(
                    String(stderr).trim() || "Claude returned no output"
                ));
                return;
            }

            resolve(answer);
        });
    });
}

function runPython(filename) {
    return new Promise((resolve, reject) => {
        let filePath;

        try {
            filePath = resolveFile(filename);
        } catch (error) {
            reject(error);
            return;
        }

        if (path.extname(filePath).toLowerCase() !== ".py") {
            reject(new Error("Only Python (.py) files can be executed"));
            return;
        }

        const child = spawn("python", [filePath], {
            cwd: WORKSPACE,
            windowsHide: true,
            env: process.env
        });

        let stdout = "";
        let stderr = "";
        let timedOut = false;

        const timeout = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, MAX_EXECUTION_TIME);

        child.stdout.on("data", data => {
            stdout += data.toString();
        });

        child.stderr.on("data", data => {
            stderr += data.toString();
        });

        child.on("error", error => {
            clearTimeout(timeout);
            reject(error);
        });

        child.on("close", code => {
            clearTimeout(timeout);

            resolve({
                success: code === 0 && !timedOut,
                exitCode: code,
                stdout,
                stderr,
                timedOut
            });
        });
    });
}

app.get("/health", (req, res) => {
    res.json({
        success: true,
        server: "AI Workspace Server",
        model: AI_MODEL,
        workspace: WORKSPACE
    });
});

app.get("/ls", (req, res) => {
    try {
        res.json(getWorkspaceFiles());
    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});

app.get("/read", (req, res) => {
    try {
        const filePath = resolveFile(req.query.file);
        const content = fs.readFileSync(filePath, "utf8");

        res.type("text/plain").send(content);
    } catch (error) {
        res.status(400).send(error.message);
    }
});

app.post("/ai", async (req, res) => {
    try {
        let { name, prompt, extension } = req.body;

        if (typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                error: "Prompt is required"
            });
        }

        prompt = prompt.trim();

        if (name !== undefined && name !== null && name !== "") {
            if (
                typeof name !== "string" ||
                !/^[a-zA-Z0-9_-]+$/.test(name)
            ) {
                return res.status(400).json({
                    error: "Invalid filename"
                });
            }

            const allowedExtensions = [
                "py",
                "c",
                "cpp",
                "java",
                "js",
                "txt",
                "html"
            ];

            const extensionMap = {
                "python": "py",
                "py": "py",
                "c": "c",
                "c++": "cpp",
                "cpp": "cpp",
                "java": "java",
                "javascript": "js",
                "js": "js",
                "txt": "txt"
            };

            extension = extensionMap[
                String(extension || "").toLowerCase().replace(/^\./, "")
            ];

            if (!extension) {
                return res.status(400).json({
                    error: "Invalid or missing file extension",
                    received: req.body.extension
                });
            }

            const filename = `${name}.${extension}`;
            const filePath = path.join(WORKSPACE, filename);

            if (fs.existsSync(filePath)) {
                return res.status(409).json({
                    error: `File ${filename} already exists`
                });
            }

            const fullPrompt = `
${RESPONSE_RULES}

Solve the following programming problem using ${extension}.

Return ONLY the complete source code.

Do not use Markdown code fences.
Do not include explanations.
Do not include comments.
Do not create or modify files.
Do not execute code.

PROBLEM:
${prompt}
`;

            const answer = await askClaude(fullPrompt, false);

            let code = String(answer).trim();

            code = code
                .replace(/^```[a-zA-Z0-9+#.-]*\s*/, "")
                .replace(/\s*```$/, "")
                .trim();

            if (!code || code === "[object Object]") {
                throw new Error("Claude did not return valid source code");
            }

            fs.writeFileSync(filePath, code + "\n", {
                encoding: "utf8",
                flag: "wx"
            });

            return res.json({
                success: true,
                filename,
                answer: `Created ${filename}`
            });
        }

        const files = getWorkspaceFiles()
            .map(file => file.name)
            .join(", ");

        const fullPrompt = `
You are an AI coding assistant working inside:

${WORKSPACE}

EXISTING WORKSPACE FILES:
${files || "The workspace is currently empty."}

USER REQUEST:
${prompt}

INSTRUCTIONS:

1. Inspect relevant existing files before answering.
2. Read actual file contents when necessary.
3. If the user asks for a fix, edit the relevant file.
4. Do not overwrite unrelated files.
5. Do not execute code unless explicitly requested.
6. Clearly report which files you read or modified.

Use your file tools when required.
`;

        const answer = await askClaude(fullPrompt, true);

        res.json({
            success: true,
            answer
        });

    } catch (error) {
        console.error("AI ERROR:", error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.post("/run", async (req, res) => {
    try {
        const result = await runPython(req.body.file);
        res.json(result);
    } catch (error) {
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

app.post("/debug", async (req, res) => {
    try {
        const { file } = req.body;

        if (!file || path.extname(file).toLowerCase() !== ".py") {
            return res.status(400).json({
                error: "Provide a Python (.py) filename"
            });
        }

        resolveFile(file);

        const attempts = [];

        for (
            let attempt = 1;
            attempt <= MAX_DEBUG_ATTEMPTS;
            attempt++
        ) {
            const result = await runPython(file);

            attempts.push({
                attempt,
                success: result.success,
                exitCode: result.exitCode,
                stdout: result.stdout,
                stderr: result.stderr,
                timedOut: result.timedOut
            });

            if (result.success) {
                return res.json({
                    success: true,
                    message: "Program executed successfully",
                    attempts
                });
            }

            if (attempt === MAX_DEBUG_ATTEMPTS) {
                break;
            }

            const errorDetails = result.timedOut
                ? "The program exceeded the execution time limit."
                : result.stderr || `Process exited with code ${result.exitCode}`;

            const debugPrompt = `
You are debugging an existing Python program.

FILE:
${file}

WORKSPACE:
${WORKSPACE}

EXECUTION ERROR:
${errorDetails}

STANDARD OUTPUT:
${result.stdout}

TASK:

1. Read the existing file.
2. Identify the cause of the error.
3. Fix the existing file.
4. Preserve its original functionality.
5. Do not create another file.
6. Do not execute the program.
7. Do not modify unrelated files.

Use the Edit tool.
`;

            const fix = await askClaude(debugPrompt, true);

            attempts[attempts.length - 1].aiFix = fix;

            resolveFile(file);
        }

        const finalResult = await runPython(file);

        attempts.push({
            attempt: "final",
            success: finalResult.success,
            exitCode: finalResult.exitCode,
            stdout: finalResult.stdout,
            stderr: finalResult.stderr,
            timedOut: finalResult.timedOut
        });

        res.json({
            success: finalResult.success,
            message: finalResult.success
                ? "Program fixed and executed successfully"
                : "Debugging attempts exhausted",
            attempts
        });

    } catch (error) {
        console.error("DEBUG ERROR:", error);

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.use((err, req, res, next) => {
    console.error(err);

    res.status(500).json({
        error: "Internal server error"
    });
});

app.listen(PORT, HOST, () => {
    console.log("-----------------------------------");
    console.log(" AI Workspace Server");
    console.log("-----------------------------------");
    console.log(`URL       : http://${HOST}:${PORT}`);
    console.log(`Workspace : ${WORKSPACE}`);
    console.log(`Model     : ${AI_MODEL}`);
    console.log("-----------------------------------");
});
