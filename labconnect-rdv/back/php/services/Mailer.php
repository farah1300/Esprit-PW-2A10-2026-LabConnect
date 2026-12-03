<?php
use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/../config/mail.php';

class Mailer {
    // Retourne true si l'email est parti, false sinon (jamais d'exception)
    public static function envoyer(?string $destinataire, string $sujet, string $message): bool {
        if (!MAIL_ACTIF || !$destinataire || !filter_var($destinataire, FILTER_VALIDATE_EMAIL)) {
            return false;
        }
        try {
            require_once __DIR__ . '/../lib/PHPMailer/Exception.php';
            require_once __DIR__ . '/../lib/PHPMailer/PHPMailer.php';
            require_once __DIR__ . '/../lib/PHPMailer/SMTP.php';

            $mail = new PHPMailer(true);
            $mail->isSMTP();
            $mail->Host       = MAIL_HOST;
            $mail->SMTPAuth   = true;
            $mail->Username   = MAIL_USER;
            $mail->Password   = MAIL_PASS;
            $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
            $mail->Port       = MAIL_PORT;
            $mail->CharSet    = 'UTF-8';
            $mail->setFrom(MAIL_USER, MAIL_NOM);
            $mail->addAddress($destinataire);
            $mail->isHTML(true);
            $mail->Subject = $sujet;

            $texte = htmlspecialchars($message);
            $mail->Body = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:2px solid #461b54;border-radius:14px;overflow:hidden">'
                . '<div style="background:#461b54;color:#f2eeeb;padding:16px 22px;font-size:20px;font-weight:bold">LabConnect</div>'
                . '<div style="padding:22px;color:#461b54;font-size:16px;line-height:1.5">' . $texte . '</div>'
                . '<div style="background:#b8d8fb;color:#461b54;padding:10px 22px;font-size:13px">Votre laboratoire d\'analyses en ligne</div>'
                . '</div>';
            $mail->AltBody = $message;
            $mail->send();
            return true;
        } catch (Throwable $e) {
            error_log('LabConnect mail: ' . $e->getMessage());
            return false;
        }
    }
}
