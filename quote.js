const inquiry = document.querySelector('#inquiry');

for (const link of document.querySelectorAll('[data-material]')) {
  link.addEventListener('click', () => {
    inquiry.elements.material.value = link.dataset.material;
  });
}

inquiry.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(inquiry);
  const lines = [
    'AK Group Inc. — Scrap Metal Quote Inquiry',
    '',
    'Company: ' + fields.get('company').trim(),
    'Business email: ' + fields.get('email').trim(),
    'Material: ' + fields.get('material'),
    'Quantity: ' + fields.get('tonnes') + ' metric tonnes',
    'Destination country and port: ' + fields.get('port').trim(),
    'Additional details: ' + (fields.get('details').trim() || 'None provided')
  ];
  if (event.submitter?.value !== 'download') {
    const subject = encodeURIComponent('AK Group Inc. — Trade inquiry');
    const body = encodeURIComponent(lines.join('\n'));
    window.location.href = 'mailto:patelaksharkumar.2002@yahoo.com?subject=' + subject + '&body=' + body;
    document.querySelector('#result').textContent = 'Send the draft from your email app, or download a copy.';
    return;
  }

  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'AK-Group-Quote-Inquiry.txt';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  document.querySelector('#result').textContent = 'Inquiry prepared. Check your downloads for the file.';
});
