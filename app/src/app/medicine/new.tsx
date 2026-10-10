import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Pill } from "@/components/Pill";
import { Button, Chip, Field, Notice, Screen, T } from "@/components/ui";
import { ApiError, api, type Medicine, type PillShape, type Schedule } from "@/lib/api";
import { scheduleWords, timeFromHHMM } from "@/lib/format";
import { color, radius, space } from "@/lib/theme";

const FORMS = ["tablet", "capsule", "sachet", "ml", "puff", "drop", "injection"];
const SHAPES: Array<[PillShape, string]> = [
  ["round", "Round"],
  ["oval", "Oval"],
  ["oblong", "Long"],
  ["capsule", "Capsule"],
  ["liquid", "Liquid"],
];
const COLORS = ["#FFFFFF", "#F2C94C", "#E8862E", "#F3D3DE", "#C2332B", "#7FB2E5", "#7BC59A", "#B9A5D8", "#8A6A4F"];
const QUICK_TIMES = ["07:00", "08:00", "13:00", "14:00", "20:00", "21:00"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function MedicineForm() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [name, setName] = useState("");
  const [strength, setStrength] = useState("");
  const [form, setForm] = useState("tablet");
  const [purpose, setPurpose] = useState("");
  const [instructions, setInstructions] = useState("");
  const [missedNote, setMissedNote] = useState("");
  const [kind, setKind] = useState<Schedule["kind"]>("daily");
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [everyDays, setEveryDays] = useState(2);
  const [units, setUnits] = useState(1);
  const [stock, setStock] = useState("");
  const [endDate, setEndDate] = useState("");
  const [critical, setCritical] = useState(false);
  const [shape, setShape] = useState<PillShape>("round");
  const [colors, setColors] = useState<string[]>(["#FFFFFF"]);
  const [customTime, setCustomTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [original, setOriginal] = useState<Medicine | null>(null);

  useEffect(() => {
    if (!edit) return;
    void api<{ medicines: Medicine[] }>("/medicines").then((r) => {
      const m = r.medicines.find((x) => x.id === edit);
      if (!m) return;
      setOriginal(m);
      setName(m.name);
      setStrength(m.strength);
      setForm(m.form);
      setPurpose(m.purpose);
      setInstructions(m.instructions);
      setMissedNote(m.missedDoseNote);
      setKind(m.schedule.kind);
      setTimes(m.schedule.times);
      if (m.schedule.kind === "weekdays") setDays(m.schedule.days);
      if (m.schedule.kind === "every") setEveryDays(m.schedule.everyDays);
      setUnits(m.unitsPerDose);
      setStock(String(m.stock));
      setEndDate(m.endDate ?? "");
      setCritical(m.critical);
      setShape(m.pill.shape);
      setColors(m.pill.colors);
    });
  }, [edit]);

  const schedule: Schedule = kind === "daily" ? { kind, times } : kind === "weekdays" ? { kind, days, times } : { kind, everyDays, times };
  const toggleTime = (t: string) => setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].sort()));

  const save = async () => {
    if (!name.trim()) return setError("Enter the medicine's name, as it's written on the strip.");
    if (times.length === 0) return setError("Choose at least one time.");
    if (stock === "" || !(Number(stock) >= 0)) return setError("Enter how many are in the house now. Use 0 if none.");
    setBusy(true);
    setError(null);
    const body = {
      name,
      strength,
      form,
      purpose,
      instructions,
      // The server fills in a safe default when this is empty; don't save the default as if someone wrote it.
      missedDoseNote: missedNote.startsWith("Don't double up.") ? "" : missedNote,
      schedule,
      unitsPerDose: units,
      startDate: original?.startDate ?? todayLocal(),
      endDate: endDate || null,
      stock: Number(stock),
      critical,
      pill: { shape, colors },
    };
    try {
      await api(edit ? `/medicines/${edit}` : "/medicines", { method: edit ? "PATCH" : "POST", body });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const changingSchedule = original && JSON.stringify(original.schedule) !== JSON.stringify(schedule);

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Pill look={{ shape, colors }} size={64} />
        <View style={{ flex: 1 }}>
          <T v="heading">{name || "New medicine"}</T>
          <T v="small" muted>
            {scheduleWords(schedule)}
          </T>
        </View>
      </View>

      <Field label="Name, as written on the strip" value={name} onChangeText={setName} placeholder="Metformin" />
      <Field label="Strength" value={strength} onChangeText={setStrength} placeholder="500 mg" />
      <Field label="What it's for" value={purpose} onChangeText={setPurpose} placeholder="Blood sugar" hint="In plain words, so everyone knows why it matters." />

      <Section title="What it looks like">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {SHAPES.map(([k, l]) => (
            <Chip key={k} role="radio" label={l} on={shape === k} onPress={() => setShape(k)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {COLORS.map((c) => {
            const on = colors[0] === c;
            return (
              <Pressable
                key={c}
                role="radio"
                aria-checked={on}
                aria-label={`Colour ${c}`}
                onPress={() => setColors(shape === "capsule" ? [c, colors[1] ?? c] : [c])}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: on ? 4 : 2, borderColor: on ? color.brand : color.line }}
              />
            );
          })}
        </View>
      </Section>

      <Section title="How much each time">
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Button kind="secondary" label="−" onPress={() => setUnits((u) => Math.max(0.5, u - 0.5))} />
          <T v="heading">
            {units === 0.5 ? "½" : units} {form}
            {units > 1 ? "s" : ""}
          </T>
          <Button kind="secondary" label="+" onPress={() => setUnits((u) => Math.min(10, u + 0.5))} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {FORMS.map((f) => (
            <Chip key={f} role="radio" label={f} on={form === f} onPress={() => setForm(f)} />
          ))}
        </View>
      </Section>

      <Section title="When">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <Chip role="radio" label="Every day" on={kind === "daily"} onPress={() => setKind("daily")} />
          <Chip role="radio" label="Some days" on={kind === "weekdays"} onPress={() => setKind("weekdays")} />
          <Chip role="radio" label="Every few days" on={kind === "every"} onPress={() => setKind("every")} />
        </View>
        {kind === "weekdays" && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {DAYS.map((d, i) => (
              <Chip key={d} label={d} on={days.includes(i)} onPress={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()))} />
            ))}
          </View>
        )}
        {kind === "every" && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Button kind="secondary" label="−" onPress={() => setEveryDays((n) => Math.max(2, n - 1))} />
            <T v="bodyBold">Every {everyDays} days</T>
            <Button kind="secondary" label="+" onPress={() => setEveryDays((n) => Math.min(31, n + 1))} />
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {[...new Set([...QUICK_TIMES, ...times])].sort().map((t) => (
            <Chip key={t} label={timeFromHHMM(t)} on={times.includes(t)} onPress={() => toggleTime(t)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field label="Another time (24-hour, like 22:30)" value={customTime} onChangeText={setCustomTime} placeholder="22:30" />
          </View>
          <Button
            kind="secondary"
            label="Add"
            onPress={() => {
              if (/^([01]\d|2[0-3]):[0-5]\d$/.test(customTime) && !times.includes(customTime)) {
                setTimes([...times, customTime].sort());
                setCustomTime("");
              } else setError("Write the time as two digits, a colon, two digits: 22:30.");
            }}
          />
        </View>
      </Section>

      <Field label="Instructions" value={instructions} onChangeText={setInstructions} placeholder="After breakfast, with water" />
      <Field label="Last day of the course (optional)" value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" hint="Leave empty for medicines taken long term." />
      <Field label="How many are in the house now" value={stock} onChangeText={setStock} keyboardType="number-pad" placeholder="30" />
      <Field
        label="If a dose is missed"
        value={missedNote}
        onChangeText={setMissedNote}
        placeholder="Copy what the leaflet or doctor says"
        hint="CareCircle doesn't give medical advice. If you leave this empty, it says not to double up and to check with the pharmacist."
        multiline
      />
      <Pressable
        role="switch"
        aria-checked={critical}
        onPress={() => setCritical(!critical)}
        style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.md, backgroundColor: critical ? color.missedSoft : color.card, borderWidth: 2, borderColor: critical ? color.missed : color.line }}
      >
        <View style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: critical ? color.missed : color.inkFaint, backgroundColor: critical ? color.missed : "transparent", alignItems: "center", justifyContent: "center" }}>
          {critical && <T style={{ color: color.white }}>✓</T>}
        </View>
        <View style={{ flex: 1 }}>
          <T v="bodyBold">Critical medicine</T>
          <T v="small" muted>
            Missed doses are flagged as urgent to the whole family.
          </T>
        </View>
      </Pressable>

      {changingSchedule && <Notice title="The new schedule starts today">Earlier days keep the old schedule, so the history stays accurate.</Notice>}
      {error && <Notice tone="error" title={error} />}
      <Button label={edit ? "Save changes" : "Add medicine"} onPress={() => void save()} loading={busy} big />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <T v="label">{title}</T>
      {children}
    </View>
  );
}
