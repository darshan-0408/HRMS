const fs = require('fs');

let content = fs.readFileSync('src/components/EmployeeForm/EmployeeForm.jsx', 'utf8');

// 1. Add formErrors state
content = content.replace(
  "const [bankType, setBankType] = useState('primary'); // 'primary' or 'secondary'",
  "const [bankType, setBankType] = useState('primary'); // 'primary' or 'secondary'\n  const [formErrors, setFormErrors] = useState({});"
);

// 2. Change handleSubmit and handleNext
content = content.replace(
  /if \(!form\.checkValidity\(\)\)[\s\S]*?return;\n    }/,
  `if (!form.checkValidity()) {
      const errors = {};
      const inputs = form.querySelectorAll('input, select, textarea');
      let firstInvalidTab = null;
      inputs.forEach(input => {
        if (!input.validity.valid) {
          errors[input.name] = input.validationMessage || "Required field";
          if (!firstInvalidTab) {
            const tabSection = input.closest('.tab-section');
            if (tabSection) firstInvalidTab = tabSection.id.replace('tab-', '');
          }
        }
      });
      setFormErrors(errors);
      if (firstInvalidTab) setActiveTab(firstInvalidTab);
      return;
    } else {
      setFormErrors({});
    }`
);

content = content.replace(
  /const tabDiv = document\.getElementById\(\`tab-\$\{activeTab\}\`\);\n    if \(tabDiv\) {[\s\S]*?}\n    }/,
  `const tabDiv = document.getElementById(\`tab-\${activeTab}\`);
    if (tabDiv) {
      const inputs = tabDiv.querySelectorAll('input, select, textarea');
      const errors = { ...formErrors };
      let hasError = false;
      for (let input of inputs) {
        if (!input.validity.valid) {
          errors[input.name] = input.validationMessage || "Required field";
          hasError = true;
        } else {
          delete errors[input.name];
        }
      }
      setFormErrors(errors);
      if (hasError) return;
    }`
);

// 3. Update the inputs to show formErrors
content = content.replace(/<input([^>]*?)name="([^"]+)"([^>]*?)\/>/g, (match, p1, name, p3) => {
  return `${match}\n              {formErrors.${name} && <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>{formErrors.${name}}</div>}`;
});
content = content.replace(/<select([^>]*?)name="([^"]+)"([^>]*?)>[\s\S]*?<\/select>/g, (match, p1, name) => {
  return `${match}\n              {formErrors.${name} && <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>{formErrors.${name}}</div>}`;
});

// 4. Update the Experience fields to be Dropdowns (replacing the newly modified string because we just regexed <input>)
content = content.replace(
  /<input type="number".*?name="expYears".*?\/>\s*\{formErrors\.expYears.*?\}/g,
  `<select name="expYears" className="form-input" defaultValue={initialData?.expYears || 0}>
                {Array.from({ length: 81 }, (_, i) => <option key={i} value={i}>{i} Years</option>)}
              </select>
              {formErrors.expYears && <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>{formErrors.expYears}</div>}`
);

content = content.replace(
  /<input type="number".*?name="expMonths".*?\/>\s*\{formErrors\.expMonths.*?\}/g,
  `<select name="expMonths" className="form-input" defaultValue={initialData?.expMonths || 0}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{i} Months</option>)}
              </select>
              {formErrors.expMonths && <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>{formErrors.expMonths}</div>}`
);

fs.writeFileSync('src/components/EmployeeForm/EmployeeForm.jsx', content);
