'use client';

type CourseRow = {
  id: string;
  selected?: boolean;
  name?: string;
  universityName?: string;
  level?: string;
  duration?: string;
  intakeMonths?: string[];
  feeAmount?: number;
  currency?: string;
  englishRequirement?: string;
  deadline?: string;
  duplicateAction?: string;
  isDuplicate?: boolean;
};

export default function CourseImportPreviewTable({
  courses,
  onToggleRow,
  onChangeField,
}: {
  courses: CourseRow[];
  onToggleRow: (id: string) => void;
  onChangeField: (id: string, field: string, value: unknown) => void;
}) {
  if (!courses.length) {
    return null;
  }

  return (
    <div className="overflow-x-auto rounded-3xl border border-slate-200">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-900 text-white">
          <tr>
            <th className="px-4 py-3">Save</th>
            <th className="px-4 py-3">Course</th>
            <th className="px-4 py-3">University</th>
            <th className="px-4 py-3">Level</th>
            <th className="px-4 py-3">Duration</th>
            <th className="px-4 py-3">Intakes</th>
            <th className="px-4 py-3">Fee</th>
            <th className="px-4 py-3">English</th>
            <th className="px-4 py-3">Duplicate</th>
          </tr>
        </thead>
        <tbody>
          {courses.map((course) => (
            <tr key={course.id} className="border-t border-slate-200 bg-white align-top">
              <td className="px-4 py-3">
                <input
                  type="checkbox"
                  checked={course.selected !== false}
                  onChange={() => onToggleRow(course.id)}
                />
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-56 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={course.name || ''}
                  onChange={(event) => onChangeField(course.id, 'name', event.target.value)}
                />
                {course.deadline ? (
                  <p className="mt-2 text-xs text-slate-500">Deadline: {course.deadline}</p>
                ) : null}
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={course.universityName || ''}
                  onChange={(event) =>
                    onChangeField(course.id, 'universityName', event.target.value)
                  }
                />
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-36 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={course.level || ''}
                  onChange={(event) => onChangeField(course.id, 'level', event.target.value)}
                />
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={course.duration || ''}
                  onChange={(event) => onChangeField(course.id, 'duration', event.target.value)}
                />
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={(course.intakeMonths || []).join(', ')}
                  onChange={(event) =>
                    onChangeField(
                      course.id,
                      'intakeMonths',
                      event.target.value
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean)
                    )
                  }
                />
              </td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <input
                    className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                    value={course.currency || 'USD'}
                    onChange={(event) => onChangeField(course.id, 'currency', event.target.value)}
                  />
                  <input
                    type="number"
                    min="0"
                    className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                    value={course.feeAmount || 0}
                    onChange={(event) =>
                      onChangeField(course.id, 'feeAmount', Number(event.target.value || 0))
                    }
                  />
                </div>
              </td>
              <td className="px-4 py-3">
                <input
                  className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                  value={course.englishRequirement || ''}
                  onChange={(event) =>
                    onChangeField(course.id, 'englishRequirement', event.target.value)
                  }
                />
              </td>
              <td className="px-4 py-3">
                <div className="space-y-2">
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] ${
                      course.isDuplicate
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {course.isDuplicate ? 'Existing match' : 'New'}
                  </span>
                  <select
                    className="w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                    value={course.duplicateAction || 'create'}
                    onChange={(event) =>
                      onChangeField(course.id, 'duplicateAction', event.target.value)
                    }
                  >
                    <option value="create">Create</option>
                    <option value="skip">Skip</option>
                    <option value="update">Update</option>
                  </select>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
