export function SkillSection({
  title,
  skills,
  tone,
}: {
  title: string;
  skills: string[];
  tone: "matched" | "missing" | "neutral";
}) {
  return (
    <div>
      <h3 className="text-xs uppercase text-gray-500 mb-2">{title}</h3>
      <div className="flex flex-wrap gap-1">
        {skills.length === 0 ? (
          <span className="text-xs text-gray-600">None listed</span>
        ) : (
          skills.map((skill) => (
            <span
              key={skill}
              className={`px-2 py-0.5 rounded text-xs ${
                tone === "matched"
                  ? "bg-green-900/40 text-green-200"
                  : tone === "missing"
                    ? "bg-red-900/40 text-red-200"
                    : "bg-gray-800 border border-gray-700 text-gray-300"
              }`}
            >
              {skill}
            </span>
          ))
        )}
      </div>
    </div>
  );
}
