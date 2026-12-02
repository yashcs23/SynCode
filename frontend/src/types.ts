export type SupportedLanguage = "javascript" | "python" | "cpp" | "java";

export interface Participant {
  id: string;
  username: string;
  color: string;
  joinedAt: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderId: string;
  color: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface RunCodeResponse {
  success: boolean;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  status: {
    id: number;
    description: string;
  };
  error?: string;
  details?: string;
  allowClientFallback?: boolean;
  runnerInfo?: {
    name: string;
    url: string;
    isCustomVm: boolean;
  };
}

export interface LanguageOption {
  id: SupportedLanguage;
  name: string;
  monacoLang: string;
  extension: string;
  iconName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { id: "javascript", name: "JavaScript (Node.js)", monacoLang: "javascript", extension: ".js", iconName: "JS" },
  { id: "python", name: "Python 3", monacoLang: "python", extension: ".py", iconName: "PY" },
  { id: "cpp", name: "C++ (GCC)", monacoLang: "cpp", extension: ".cpp", iconName: "C++" },
  { id: "java", name: "Java (OpenJDK)", monacoLang: "java", extension: ".java", iconName: "JV" },
];

export const LANGUAGE_IDS: Record<SupportedLanguage, number> = {
  javascript: 102,
  python: 100,
  cpp: 105,
  java: 91,
};

export const STARTER_CODE: Record<SupportedLanguage, string> = {
  javascript: `// Welcome to Syncode!\n// Collaborate with teammates in real-time.\n\nfunction greet(name) {\n  return \`Hello, \${name}! Ready to code together?\`;\n}\n\nconsole.log(greet("Developer"));\n\n// Sample loop\nfor (let i = 1; i <= 5; i++) {\n  console.log(\`Step \${i}: Collaboration in sync\`);\n}\n`,
  python: `# Welcome to Syncode!\n# Real-time collaborative coding room\n\ndef solve():\n    message = "Hello from Syncode Python session!"\n    print(message)\n    \n    # Process sample data\n    numbers = [1, 2, 3, 4, 5]\n    squares = [n ** 2 for n in numbers]\n    print(f"Squares: {squares}")\n\nif __name__ == "__main__":\n    solve()\n`,
  cpp: `// Welcome to Syncode!\n#include <iostream>\n#include <vector>\n#include <string>\n\nint main() {\n    std::cout << "Hello from Syncode C++ session!" << std::endl;\n    \n    std::vector<std::string> teammates = {"Alice", "Bob", "Charlie"};\n    for (const auto& member : teammates) {\n        std::cout << "Connected: " << member << std::endl;\n    }\n    \n    return 0;\n}\n`,
  java: `// Welcome to Syncode!\n// Note: Class name must be Main for Judge0 Java submissions.\nimport java.util.ArrayList;\nimport java.util.List;\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Syncode Java session!");\n        \n        List<String> features = new ArrayList<>();\n        features.add("Real-time Monaco editing");\n        features.add("Yjs CRDT synchronization");\n        features.add("Live chat & presence");\n        features.add("Judge0 code execution");\n        \n        for (String feat : features) {\n            System.out.println("• " + feat);\n        }\n    }\n}\n`,
};