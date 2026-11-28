import React, { useEffect, useMemo, useRef, useState } from "react";
import moment from "moment";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import ReactApexChart from "react-apexcharts";
import { httpClient } from "../../utils/HttpClient";
import { server } from "../../constants";
import "./CustomerChat.css";

const QUICK_PROMPTS = [
  { icon: "🏆", label: "บริการขายดี", description: "จัดอันดับบริการและโปรโมชั่นตามยอดขาย", query: "ในช่วงนี้ยอดขายโปรโมชั่นตัวไหนสูงสุด เรียง 10 อันดับพร้อมสรุปให้หน่อย" },
  { icon: "👥", label: "กลุ่มลูกค้า", description: "ดูบริการที่นิยมแยกตามอายุและเพศ", query: "ลูกค้าแต่ละช่วงอายุและเพศนิยมบริการหมวดไหน" },
  { icon: "📈", label: "แนวโน้มยอดขาย", description: "ดูยอดขายรายวันและช่วงที่ขายดี", query: "แสดงแนวโน้มยอดขายรายวันและสรุปช่วงที่ขายดี" },
];

const makeWelcomeMessage = () => ({
  id: "welcome",
  sender: "assistant",
  text: "สวัสดีค่ะ นี่คือผู้ช่วยวิเคราะห์ข้อมูล ALA Clinic ถามเรื่องยอดขาย โปรโมชั่น และกลุ่มลูกค้าได้เลยค่ะ ผลวิเคราะห์จะแสดงเป็นกราฟเมื่อมีข้อมูลในช่วงวันที่เลือก",
  time: moment().format("HH:mm"),
});

const money = (value) => new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  maximumFractionDigits: 0,
}).format(Number(value) || 0);

function AnalyticsChart({ chart }) {
  const options = useMemo(() => ({
    chart: {
      type: chart.type,
      toolbar: { show: false },
      fontFamily: "Prompt, sans-serif",
      animations: { enabled: true },
    },
    colors: ["#c5953a", "#55c5d9", "#718096", "#e9c070"],
    // ApexCharts reads plotOptions.bar during initialization even for line charts.
    // Keep the bar config present for every chart type to avoid a runtime crash.
    plotOptions: {
      bar: chart.type === "bar"
        ? { horizontal: true, borderRadius: 5, distributed: false, barHeight: "62%" }
        : {},
    },
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: chart.type === "line" ? 3 : 0 },
    xaxis: {
      categories: chart.categories || [],
      tickAmount: chart.type === "line" ? 10 : undefined,
      labels: { rotate: chart.type === "line" ? -35 : 0, hideOverlappingLabels: true, style: { colors: "#718096", fontSize: "11px" } },
    },
    yaxis: {
      labels: { formatter: (value) => chart.type === "line" ? money(value) : value, style: { colors: "#718096" } },
    },
    tooltip: { y: { formatter: money } },
    grid: { borderColor: "#edf0f4", strokeDashArray: 4 },
    legend: { show: true, fontFamily: "Prompt, sans-serif" },
    noData: { text: "ไม่มีข้อมูลในช่วงวันที่นี้" },
  }), [chart]);

  return (
    <div className="analytics-chart-card">
      <div className="analytics-chart-title">{chart.title}</div>
      <ReactApexChart options={options} series={chart.series || []} type={chart.type} height={Math.max(280, Math.min(440, (chart.categories?.length || 5) * 34))} />
    </div>
  );
}

function formatAssistantInline(text, keyPrefix) {
  return String(text).split(/(\*\*[^*]+?\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function AssistantText({ text }) {
  return (
    <div className="analytics-rich-text">
      {String(text || "").split(/\r?\n/).map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed || /^-{3,}$/.test(trimmed)) return <div className="analytics-rich-spacer" key={`space-${index}`} />;

        const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
        if (heading) return <h3 key={`heading-${index}`}>{formatAssistantInline(heading[1], `heading-${index}`)}</h3>;

        const numbered = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numbered) {
          return <div className="analytics-rich-list-item" key={`number-${index}`}><span>{numbered[1]}.</span><div>{formatAssistantInline(numbered[2], `number-${index}`)}</div></div>;
        }

        const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bullet) {
          return <div className="analytics-rich-list-item" key={`bullet-${index}`}><span>•</span><div>{formatAssistantInline(bullet[1], `bullet-${index}`)}</div></div>;
        }

        return <p key={`paragraph-${index}`}>{formatAssistantInline(trimmed, `paragraph-${index}`)}</p>;
      })}
    </div>
  );
}

export default function CustomerChat() {
  const today = moment().format("YYYY-MM-DD");
  const [startDate, setStartDate] = useState(moment().startOf("year").format("YYYY-MM-DD"));
  const [endDate, setEndDate] = useState(today);
  const [messages, setMessages] = useState([makeWelcomeMessage()]);
  const [inputMessage, setInputMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const container = messagesContainerRef.current;
    container?.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, isTyping]);

  const sendMessage = async (textToSend) => {
    const message = (textToSend || inputMessage).trim();
    if (!message || isTyping) return;
    if (startDate > endDate) {
      setErrorMessage("วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด");
      return;
    }

    setErrorMessage("");
    setMessages((current) => [...current, {
      id: `user-${Date.now()}`,
      sender: "user",
      text: message,
      time: moment().format("HH:mm"),
    }]);
    setInputMessage("");
    setIsTyping(true);

    try {
      const response = await httpClient.post(server.CHAT_ASK_URL, {
        message,
        sessionId,
        startDate,
        endDate,
      }, { timeout: 60000 });
      const data = response?.data || {};
      if (!data.reply) throw new Error("Agent ไม่ได้ส่งคำตอบกลับมา");
      if (data.sessionId) setSessionId(data.sessionId);
      const nextChart = data.chart || null;
      const nextDateRange = data.dateRange || null;
      setMessages((current) => {
        const duplicateChart = nextChart && current.some((entry) =>
          entry.chart && JSON.stringify({ chart: entry.chart, dateRange: entry.dateRange }) ===
          JSON.stringify({ chart: nextChart, dateRange: nextDateRange })
        );
        return [...current, {
          id: `assistant-${Date.now()}`,
          sender: "assistant",
          text: data.reply,
          time: moment().format("HH:mm"),
          chart: duplicateChart ? null : nextChart,
          chartNote: duplicateChart ? "กราฟชุดเดียวกันแสดงไว้ก่อนหน้าแล้ว" : data.chartNote || null,
          dateRange: nextDateRange,
        }];
      });
    } catch (error) {
      const status = error?.response?.status;
      const serverMessage = error?.response?.data?.error;
      const messageText = status === 404
        ? "Backend ยังไม่มี chat endpoint สำหรับ Agent กรุณาตั้งค่าและ deploy Backend ก่อน"
        : status === 403 || status === 502
          ? "Backend ยังไม่มีสิทธิ์เรียก Gemini Enterprise Agent กรุณาตรวจสอบ project, engine และ IAM"
          : serverMessage || "เชื่อมต่อ Agent ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง";
      setErrorMessage(messageText);
    } finally {
      setIsTyping(false);
      inputRef.current?.focus();
    }
  };

  const resetChat = () => {
    setMessages([makeWelcomeMessage()]);
    setSessionId(null);
    setErrorMessage("");
  };

  return (
    <div className="content-wrapper clinic-analytics-page">
      <section className="content clinic-analytics-content">
        <div className="clinic-analytics-workspace">
          <aside className="analytics-sidebar">
            <div className="analytics-sidebar-heading">ขอบเขตการวิเคราะห์</div>
            <p>ข้อมูลยอดขายถูกสรุปเป็นภาพรวม ไม่ส่งชื่อ เบอร์โทร หรือประวัติรายบุคคลให้ Agent</p>
            <label htmlFor="analytics-start-date">ตั้งแต่วันที่</label>
            <DatePicker id="analytics-start-date" className="form-control form-control-sm" selected={moment(startDate).toDate()} maxDate={moment(endDate).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && setStartDate(moment(date).format("YYYY-MM-DD"))} />
            <label htmlFor="analytics-end-date">ถึงวันที่</label>
            <DatePicker id="analytics-end-date" className="form-control form-control-sm" selected={moment(endDate).toDate()} minDate={moment(startDate).toDate()} maxDate={moment(today).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && setEndDate(moment(date).format("YYYY-MM-DD"))} />
            {messages.length > 1 && (
              <>
                <div className="analytics-sidebar-heading analytics-quick-heading">ถามต่อได้เลย</div>
                <div className="analytics-quick-list">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button key={prompt.label} type="button" onClick={() => sendMessage(prompt.query)} disabled={isTyping}>
                      <span>{prompt.icon}</span><span>{prompt.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="analytics-data-note">
              <strong>ข้อมูลที่ยังไม่มี</strong>
              <span>ฐานข้อมูลยังไม่บันทึกช่องทางที่มาของลูกค้า เช่น Facebook, TikTok หรือการแนะนำต่อ จึงยังเปรียบเทียบผลตามช่องทางไม่ได้</span>
            </div>
          </aside>

          <main className="analytics-chat-panel">
            <header className="analytics-chat-header">
              <div className="analytics-assistant-avatar">ALA</div>
              <div>
                <strong>ALA Marketing Analyst</strong>
                <span>วิเคราะห์ข้อมูลรวมจากระบบคลินิก</span>
              </div>
              <button type="button" className="analytics-reset-button" onClick={resetChat} title="เริ่มบทสนทนาใหม่">เริ่มใหม่</button>
            </header>

            <div ref={messagesContainerRef} className="analytics-messages" aria-live="polite">
              {messages.length === 1 ? (
                <div className="analytics-welcome-state">
                  <div className="analytics-welcome-mark">ALA</div>
                  <div className="analytics-welcome-eyebrow">ALA CLINIC · MARKETING INSIGHTS</div>
                  <h2>วันนี้อยากรู้อะไรเกี่ยวกับคลินิก?</h2>
                  <p>เลือกหัวข้อเริ่มต้น หรือพิมพ์คำถามของคุณได้เลย</p>
                  <div className="analytics-suggestion-grid">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button key={prompt.label} type="button" onClick={() => sendMessage(prompt.query)} disabled={isTyping}>
                        <span className="analytics-suggestion-icon">{prompt.icon}</span>
                        <span className="analytics-suggestion-copy">
                          <strong>{prompt.label}</strong>
                          <small>{prompt.description}</small>
                        </span>
                        <i className="fas fa-arrow-up" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <div className="analytics-welcome-range">
                    <i className="far fa-calendar-alt" aria-hidden="true" />
                    วิเคราะห์ข้อมูล {moment(startDate).format("D MMM YYYY")} – {moment(endDate).format("D MMM YYYY")}
                  </div>
                </div>
              ) : messages.map((message) => (
                <article key={message.id} className={`analytics-message analytics-message-${message.sender}`}>
                  <div className="analytics-message-bubble">
                    <div className="analytics-message-text">
                      {message.sender === "assistant" ? <AssistantText text={message.text} /> : message.text}
                    </div>
                    {message.chart && <AnalyticsChart chart={message.chart} />}
                    {message.chartNote && <div className="analytics-chart-note">{message.chartNote}</div>}
                    {message.dateRange && <div className="analytics-range-note">ข้อมูล {moment(message.dateRange.startDate).format("D MMM YYYY")} – {moment(message.dateRange.endDate).format("D MMM YYYY")}</div>}
                  </div>
                  <time>{message.time}</time>
                </article>
              ))}
              {isTyping && <div className="analytics-typing">กำลังวิเคราะห์ข้อมูล…</div>}
            </div>

            {errorMessage && <div className="analytics-error" role="alert">{errorMessage}</div>}

            <form className="analytics-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}>
              <textarea
                ref={inputRef}
                value={inputMessage}
                onChange={(event) => setInputMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="ถามยอดขายหรือกลุ่มลูกค้า เช่น บริการไหนขายดีที่สุดตั้งแต่ต้นปี"
                rows={2}
                maxLength={2000}
                disabled={isTyping}
                aria-label="พิมพ์คำถามวิเคราะห์ข้อมูล"
              />
              <button type="submit" disabled={isTyping || !inputMessage.trim()} aria-label="ส่งคำถาม">ส่ง</button>
            </form>
            <div className="analytics-composer-footnote">ใช้เฉพาะข้อมูลเพื่อการวิเคราะห์ภายใน · กรุณาอย่าพิมพ์ชื่อหรือข้อมูลระบุตัวลูกค้า</div>
          </main>
        </div>
      </section>
    </div>
  );
}
