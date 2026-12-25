/* ============================================================
   LabConnect – Validation & parsing sécurisé des fichiers uploadés
   (ordonnances PDF/JPG/PNG et images laboratoires PNG/JPG/WebP)
   ============================================================ */
'use strict';

const crypto = require('crypto');

function parseOrdonnanceUpload(dataUrl, originalName = '') {
  const m = /^data:(application\/pdf|image\/jpeg|image\/jpg|image\/png);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if (!m) return { error: "L'ordonnance doit être un fichier PDF, JPG ou PNG valide." };
  const mime = m[1].toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 2 * 1024 * 1024) {
    return { error: "L'ordonnance ne doit pas dépasser 2 Mo." };
  }
  const isPdf = mime === 'application/pdf' && buf.slice(0, 5).toString('ascii') === '%PDF-';
  const isPng = mime === 'image/png' && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = (mime === 'image/jpeg' || mime === 'image/jpg') && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!isPdf && !isPng && !isJpg) {
    return { error: "Le contenu du fichier d'ordonnance ne correspond pas à un PDF, JPG ou PNG valide." };
  }
  const ext = isPdf ? 'pdf' : isPng ? 'png' : 'jpg';
  const filename = `ord_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  return { buf, filename, originalName: String(originalName || filename).slice(0, 120) };
}

function parseImageUpload(dataUrl) {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if (!m) return { error: 'Format image invalide (PNG, JPG ou WebP uniquement).' };
  const type = m[1].toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 2 * 1024 * 1024) {
    return { error: "L'image ne doit pas dépasser 2 Mo." };
  }
  const isPng = type === 'png' && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = (type === 'jpeg' || type === 'jpg') && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = type === 'webp' && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if (!isPng && !isJpg && !isWebp) {
    return { error: 'Fichier image corrompu ou non reconnu.' };
  }
  const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
  return { buf, ext };
}

module.exports = { parseOrdonnanceUpload, parseImageUpload };
