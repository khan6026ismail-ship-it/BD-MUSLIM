export const intl=v=>{const d=v.replace(/[০-৯]/g,c=>'০১২৩৪৫৬৭৮৯'.indexOf(c)).replace(/\D/g,'');
if(/^01[3-9]\d{8}$/.test(d))return '+88'+d;if(/^8801[3-9]\d{8}$/.test(d))return '+'+d;
if(/^[79]\d{7}$/.test(d))return '+968'+d;if(/^968[79]\d{7}$/.test(d))return '+'+d;return null};
export const mail=p=>p.slice(1)+'@phone.ekhaneisob.app';
