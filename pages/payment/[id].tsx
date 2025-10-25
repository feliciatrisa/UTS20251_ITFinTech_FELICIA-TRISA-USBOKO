import { useEffect, useState } from "react";
import { useRouter } from "next/router";

export default function PaymentStatus() {
  const { query } = useRouter();
  const [status, setStatus] = useState<string>("MENUNGGU");
  const [paymentLink, setPaymentLink] = useState<string>("");
  const [phoneNumber, setPhoneNumber] = useState<string>("");
  const [notificationSent, setNotificationSent] = useState<boolean>(false);

  // Function to send WhatsApp notification
  const sendWhatsAppNotification = async (phone: string, orderId: string) => {
    try {
      console.log('📱 Sending WhatsApp notification to:', phone);
      const response = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: phone,
          message: `🎉 Pembayaran Berhasil!\n\nOrder ID: ${orderId}\nStatus: LUNAS\n\nTerima kasih atas pembayaran Anda. Pesanan Anda sedang diproses.`
        }),
      });

      if (response.ok) {
        console.log('✅ WhatsApp notification sent successfully');
        setNotificationSent(true);
      } else {
        console.error('❌ Failed to send WhatsApp notification');
      }
    } catch (error) {
      console.error('❌ Error sending WhatsApp notification:', error);
    }
  };

  useEffect(() => {
    if (!query.id) return;
    const url = `/api/checkout/${query.id}`;
    const tick = async () => {
      try {
        console.log('🔄 Checking payment status for order:', query.id);
        const r = await fetch(url);
        const d = await r.json();
        console.log('📊 Payment status response:', d);
        
        // Update phone number if available
        if (d?.phone) {
          console.log('📱 Phone number found:', d.phone);
          setPhoneNumber(d.phone);
        }
        
        // Check for status change to LUNAS
        if (d?.status) {
          console.log('💰 Current status from API:', d.status, '| Local status:', status);
          
          // If status is LUNAS and we haven't sent notification yet
          if (d.status === "LUNAS" && !notificationSent && d.phone) {
            console.log('🎉 Payment is LUNAS! Sending WhatsApp notification...');
            sendWhatsAppNotification(d.phone, String(query.id));
          }
          
          // Update local status
          if (d.status !== status) {
            console.log('🔄 Status updated from', status, 'to:', d.status);
            setStatus(d.status);
          }
        }
        
        if (d?.data?.paymentLink) setPaymentLink(d.data.paymentLink);
      } catch (error) {
        console.error('❌ Error checking payment status:', error);
      }
    };
    tick();
    const t = setInterval(tick, 3000);
    return () => clearInterval(t);
  }, [query.id, notificationSent]);

  const isLunas = status === "LUNAS";

  return (
    <div style={{maxWidth: 700, margin:"24px auto", padding:16}}>
      <h1>Payment Status</h1>
      <p>Order: <b>{String(query.id || "")}</b></p>
      <p>Status: <b>{isLunas ? "LUNAS" : "MENUNGGU PEMBAYARAN"}</b></p>

      {!isLunas && paymentLink && (
        <a href={paymentLink} target="_blank" rel="noreferrer"
           style={{display:"inline-block", marginTop:8, padding:"8px 14px",
                   background:"black", color:"white", borderRadius:8, textDecoration:"none"}}>
          Buka Invoice
        </a>
      )}

      {isLunas && (
        <div style={{marginTop: 16, padding: 16, background: "#d4edda", border: "1px solid #c3e6cb", borderRadius: 8}}>
          <h3 style={{color: "#155724", margin: 0}}>✅ Pembayaran Berhasil!</h3>
          <p style={{color: "#155724", margin: "8px 0 0 0"}}>
            {notificationSent ? "Notifikasi WhatsApp telah dikirim" : "Mengirim notifikasi WhatsApp..."}
          </p>
        </div>
      )}
      
      {/* Debug info */}
      <div style={{marginTop: 20, padding: 10, background: "#f5f5f5", borderRadius: 5}}>
        <h3>Debug Info:</h3>
        <p>Current Status: {status}</p>
        <p>Order ID: {String(query.id || "")}</p>
        <p>Payment Link: {paymentLink ? "Available" : "Not available"}</p>
        <p>Phone Number: {phoneNumber || "Not available"}</p>
        <p>Notification Sent: {notificationSent ? "Yes" : "No"}</p>
      </div>
    </div>
  );
}
