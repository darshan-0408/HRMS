import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, User, Briefcase, Heart, Phone, Landmark } from 'lucide-react';
import { useQuery, useMutation } from '../../../api/apollo.js';
import { GET_DEPARTMENTS, GET_DESIGNATIONS, GET_EMP_TYPES, GET_EMP_CATEGORIES, GET_STREAMS } from '../../../api/settingsQueries';
import { LIST_EMPLOYEES, GET_EMPLOYEE, CREATE_EMPLOYEE, UPDATE_EMPLOYEE } from '../../../api/employeeQueries';
import styles from './EmployeeFormPage.module.css';

const VALIDATORS = {
  email: { pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Please enter a valid email address' },
  mobile: { pattern: /^[6-9]\d{9}$/, message: 'Please enter a valid 10-digit mobile number' },
  aadhaar: { pattern: /^\d{12}$/, message: 'Aadhaar must be exactly 12 digits' },
  pan: { pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/, message: 'PAN must follow format: ABCDE1234F' },
};

// Helper: label with red asterisk
const Label = ({ children, required }) => (
  <label className="form-label">
    {children}{required && <span className={styles.required}> *</span>}
  </label>
);

export default function EmployeeFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [bankType, setBankType] = useState('primary');
  const [bankDetails, setBankDetails] = useState({
    primary: { accountType: '', accountNo: '', bankName: '', ifsc: '' },
    secondary: { accountType: '', accountNo: '', bankName: '', ifsc: '' }
  });

  // Queries
  const { data: deptData } = useQuery(GET_DEPARTMENTS);
  const { data: desigData } = useQuery(GET_DESIGNATIONS);
  const { data: typeData } = useQuery(GET_EMP_TYPES);
  const { data: catData } = useQuery(GET_EMP_CATEGORIES);
  const { data: empListData } = useQuery(LIST_EMPLOYEES, { variables: { limit: 500 } });
  const { data: streamData } = useQuery(GET_STREAMS);
  const { data: empDetail, loading: detailLoading } = useQuery(GET_EMPLOYEE, {
    variables: { id },
    skip: !isEdit,
    fetchPolicy: 'network-only'
  });

  const departments = deptData?.listDepartments || [];
  const designations = desigData?.listDesignations || [];
  const empTypes = typeData?.listEmployeeTypes || [];
  const empCategories = catData?.listEmployeeCategories || [];
  const allEmployees = empListData?.listEmployees?.employees || [];
  const programs = streamData?.getStreams?.[0]?.programs || [];
  const employee = empDetail?.getEmployee;

  useEffect(() => {
    if (employee?.bankAccounts?.length) {
      const primary = employee.bankAccounts.find(b => b.accountCategory === 'primary') || {};
      const secondary = employee.bankAccounts.find(b => b.accountCategory === 'secondary') || {};
      setBankDetails({
        primary: { accountType: primary.accountType || '', accountNo: primary.accountNo || '', bankName: primary.bankName || '', ifsc: primary.ifsc || '' },
        secondary: { accountType: secondary.accountType || '', accountNo: secondary.accountNo || '', bankName: secondary.bankName || '', ifsc: secondary.ifsc || '' }
      });
    }
  }, [employee]);

  const [createEmployee, { loading: creating }] = useMutation(CREATE_EMPLOYEE);
  const [updateEmployee, { loading: updating }] = useMutation(UPDATE_EMPLOYEE);

  const handleBankChange = (field, value) => {
    setBankDetails(prev => ({
      ...prev,
      [bankType]: { ...prev[bankType], [field]: value }
    }));
  };

  // Real-time field validation on blur
  const validateField = useCallback((name, value) => {
    if (VALIDATORS[name]) {
      if (value && !VALIDATORS[name].pattern.test(name === 'pan' ? value.toUpperCase() : value)) {
        setErrors(prev => ({ ...prev, [name]: VALIDATORS[name].message }));
      } else {
        setErrors(prev => { const copy = { ...prev }; delete copy[name]; return copy; });
      }
    }
    // Required check
    const requiredFields = ['firstName', 'lastName', 'email', 'mobile', 'departmentId', 'designationId', 'doj'];
    if (requiredFields.includes(name) && !value) {
      setErrors(prev => ({ ...prev, [name]: 'This field is required' }));
    }
  }, []);

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    validateField(name, value);
  };

  // Check if form can be submitted
  const isFormValid = useCallback(() => {
    const form = document.getElementById('emp-full-form');
    if (!form) return false;
    const fd = new FormData(form);
    const requiredFields = ['firstName', 'lastName', 'email', 'mobile', 'departmentId', 'designationId', 'doj'];
    for (const field of requiredFields) {
      if (!fd.get(field)) return false;
    }
    // Check pattern validations
    const email = fd.get('email');
    if (email && !VALIDATORS.email.pattern.test(email)) return false;
    const mobile = fd.get('mobile');
    if (mobile && !VALIDATORS.mobile.pattern.test(mobile)) return false;
    const aadhaar = fd.get('aadhaar');
    if (aadhaar && !VALIDATORS.aadhaar.pattern.test(aadhaar)) return false;
    const pan = fd.get('pan');
    if (pan && !VALIDATORS.pan.pattern.test(pan.toUpperCase())) return false;
    return true;
  }, []);

  const [canSubmit, setCanSubmit] = useState(false);

  // Re-check form validity on any input change
  const handleInputChange = (e) => {
    // If the field was touched, re-validate
    if (touched[e.target.name]) {
      validateField(e.target.name, e.target.value);
    }
    // Debounced validity check
    setTimeout(() => setCanSubmit(isFormValid()), 0);
  };

  // Also check on mount (for edit mode with pre-filled data)
  useEffect(() => {
    const timer = setTimeout(() => setCanSubmit(isFormValid()), 300);
    return () => clearTimeout(timer);
  }, [employee, isFormValid]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    // Final full validation
    const errs = {};
    const requiredFields = { firstName: 'First Name', lastName: 'Last Name', email: 'Email', mobile: 'Contact', departmentId: 'HR Department', designationId: 'Designation', doj: 'Date of Joining' };
    for (const [key, label] of Object.entries(requiredFields)) {
      if (!fd.get(key)) errs[key] = `${label} is required`;
    }
    // Pattern checks
    for (const [key, v] of Object.entries(VALIDATORS)) {
      const val = fd.get(key);
      if (val && !v.pattern.test(key === 'pan' ? val.toUpperCase() : val)) errs[key] = v.message;
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      setTouched(prev => { const t = { ...prev }; Object.keys(errs).forEach(k => t[k] = true); return t; });
      setTimeout(() => {
        const el = document.querySelector(`.${styles.errorText}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
      return;
    }
    setErrors({});

    const input = {
      title: fd.get('title') || undefined,
      firstName: fd.get('firstName'),
      lastName: fd.get('lastName'),
      email: fd.get('email'),
      mobile: fd.get('mobile'),
      departmentId: fd.get('departmentId') || undefined,
      academicDept: fd.get('academicDept') || undefined,
      designationId: fd.get('designationId') || undefined,
      doj: fd.get('doj') || undefined,
      empTypeId: fd.get('empTypeId') || undefined,
      empSubType: fd.get('empSubType') || undefined,
      empCategoryId: fd.get('empCategoryId') || undefined,
      hiringSource: fd.get('hiringSource') || undefined,
      expYears: fd.get('expYears') ? parseInt(fd.get('expYears'), 10) : undefined,
      expMonths: fd.get('expMonths') ? parseInt(fd.get('expMonths'), 10) : undefined,
      qualification: fd.get('qualification') || undefined,
      reportingTo: fd.get('reportingTo') || undefined,
      fatherName: fd.get('fatherName') || undefined,
      aadhaar: fd.get('aadhaar') || undefined,
      pan: fd.get('pan') ? fd.get('pan').toUpperCase() : undefined,
      passport: fd.get('passport') || undefined,
      pfNumber: fd.get('pfNumber') || undefined,
      esicNumber: fd.get('esicNumber') || undefined,
      dob: fd.get('dob') || undefined,
      bloodGroup: fd.get('bloodGroup') || undefined,
      gender: fd.get('gender') || undefined,
      maritalStatus: fd.get('maritalStatus') || undefined,
      religion: fd.get('religion') || undefined,
      caste: fd.get('caste') || undefined,
      personalCategory: fd.get('personalCategory') || undefined,
      secondaryEmail: fd.get('secondaryEmail') || undefined,
      secondaryContact: fd.get('secondaryContact') || undefined,
      scholarLink: fd.get('scholarLink') || undefined,
      linkedinLink: fd.get('linkedinLink') || undefined,
      address: {
        address1: fd.get('address1') || '',
        address2: fd.get('address2') || '',
        country: fd.get('country') || 'India',
        state: fd.get('state') || '',
        city: fd.get('city') || '',
        pincode: fd.get('pincode') || '',
      },
      bankAccounts: [
        ...(bankDetails.primary.accountNo ? [{
          accountCategory: 'primary', accountType: bankDetails.primary.accountType || undefined,
          accountNo: bankDetails.primary.accountNo || undefined, bankName: bankDetails.primary.bankName || undefined,
          ifsc: bankDetails.primary.ifsc || undefined,
        }] : []),
        ...(bankDetails.secondary.accountNo ? [{
          accountCategory: 'secondary', accountType: bankDetails.secondary.accountType || undefined,
          accountNo: bankDetails.secondary.accountNo || undefined, bankName: bankDetails.secondary.bankName || undefined,
          ifsc: bankDetails.secondary.ifsc || undefined,
        }] : []),
      ],
    };

    try {
      if (isEdit) await updateEmployee({ variables: { id, input } });
      else await createEmployee({ variables: { input } });
      navigate(isEdit ? `/employees/${id}` : '/employees');
    } catch (err) { 
      const msg = err.message.toLowerCase();
      const errsMap = {};
      if (msg.includes('email')) errsMap.email = err.message;
      else if (msg.includes('mobile') || msg.includes('phone')) errsMap.mobile = err.message;
      else if (msg.includes('aadhaar')) errsMap.aadhaar = err.message;
      else if (msg.includes('pan')) errsMap.pan = err.message;
      else errsMap.firstName = err.message; // fallback below first name instead of alert window

      setErrors(errsMap);
      setTouched(prev => { const t = { ...prev }; Object.keys(errsMap).forEach(k => t[k] = true); return t; });
      setTimeout(() => {
        const el = document.querySelector(`.${styles.errorText}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }
  };

  if (isEdit && detailLoading) {
    return <div className="page-wrapper"><p className="text-muted text-center py-4">Loading employee data...</p></div>;
  }

  const d = employee || {};
  const errClass = (name) => (errors[name] && touched[name]) ? styles.inputError : '';

  return (
    <div className="page-wrapper" style={{ padding: 0 }}>
      <div className={styles.pageContainer}>
        <div className={styles.pageHeader}>
          <button className="btn-icon" onClick={() => navigate(isEdit ? `/employees/${id}` : '/employees')}>
            <ArrowLeft size={20} />
          </button>
          <h2 className={styles.pageTitle}>{isEdit ? 'Update Employee' : 'Add New Employee'}</h2>
        </div>

        <form id="emp-full-form" onSubmit={handleSubmit} onChange={handleInputChange} noValidate>

          {/* === BASIC DETAILS === */}
          <div className={styles.formCard}>
            <div className={styles.sectionHeader}><User size={18} /> Basic Details</div>
            <div className={styles.sectionBody}>
              <div className={styles.formGrid}>
                <div className="form-group">
                  <Label>Title</Label>
                  <select name="title" className="form-input" defaultValue={d.title || ''}>
                    <option value="">Select Title</option>
                    <option value="Mr">Mr.</option><option value="Ms">Ms.</option>
                    <option value="Mrs">Mrs.</option><option value="Dr">Dr.</option><option value="Prof">Prof.</option>
                  </select>
                </div>
                <div className="form-group">
                  <Label required>First Name</Label>
                  <input type="text" name="firstName" className={`form-input ${errClass('firstName')}`} defaultValue={d.firstName || ''} onBlur={handleBlur} />
                  {errors.firstName && touched.firstName && <div className={styles.errorText}>{errors.firstName}</div>}
                </div>
                <div className="form-group">
                  <Label required>Last Name</Label>
                  <input type="text" name="lastName" className={`form-input ${errClass('lastName')}`} defaultValue={d.lastName || ''} onBlur={handleBlur} />
                  {errors.lastName && touched.lastName && <div className={styles.errorText}>{errors.lastName}</div>}
                </div>
                <div className="form-group">
                  <Label required>Email</Label>
                  <input type="email" name="email" className={`form-input ${errClass('email')}`} defaultValue={d.email || ''} onBlur={handleBlur} />
                  {errors.email && touched.email && <div className={styles.errorText}>{errors.email}</div>}
                </div>
                <div className="form-group">
                  <Label required>Contact</Label>
                  <input type="text" name="mobile" className={`form-input ${errClass('mobile')}`} defaultValue={d.mobile || ''} maxLength={10} onBlur={handleBlur} />
                  {errors.mobile && touched.mobile && <div className={styles.errorText}>{errors.mobile}</div>}
                </div>
              </div>
            </div>
          </div>

          {/* === WORK DETAILS === */}
          <div className={styles.formCard}>
            <div className={styles.sectionHeader}><Briefcase size={18} /> Work Details</div>
            <div className={styles.sectionBody}>
              <div className={styles.formGrid}>
                <div className="form-group">
                  <Label required>HR Department</Label>
                  <select name="departmentId" className={`form-input ${errClass('departmentId')}`} defaultValue={d.departmentId || ''} onBlur={handleBlur}>
                    <option value="">Select Department</option>
                    {departments.map(dep => <option key={dep._id} value={dep._id}>{dep.deptName}</option>)}
                  </select>
                  {errors.departmentId && touched.departmentId && <div className={styles.errorText}>{errors.departmentId}</div>}
                </div>
                <div className="form-group">
                  <Label>Academics Department</Label>
                  <select name="academicDept" className="form-input" defaultValue={d.academicDept || ''}>
                    <option value="">Select Program</option>
                    {programs.map(p => <option key={p._id || p.code} value={`${p.code} - ${p.name}`}>{p.code} - {p.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label required>Designation</Label>
                  <select name="designationId" className={`form-input ${errClass('designationId')}`} defaultValue={d.designationId || ''} onBlur={handleBlur}>
                    <option value="">Select Designation</option>
                    {designations.map(des => <option key={des._id} value={des._id}>{des.name}</option>)}
                  </select>
                  {errors.designationId && touched.designationId && <div className={styles.errorText}>{errors.designationId}</div>}
                </div>
                <div className="form-group">
                  <Label required>Date of Joining</Label>
                  <input type="date" name="doj" className={`form-input ${errClass('doj')}`} defaultValue={d.doj?.slice(0, 10) || ''} onBlur={handleBlur} />
                  {errors.doj && touched.doj && <div className={styles.errorText}>{errors.doj}</div>}
                </div>
                <div className="form-group">
                  <Label>Employee Type</Label>
                  <select name="empTypeId" className="form-input" defaultValue={d.empTypeId || ''}>
                    <option value="">Select Type</option>
                    {empTypes.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label>Employee Sub Type</Label>
                  <input type="text" name="empSubType" className="form-input" defaultValue={d.empSubType || ''} />
                </div>
                <div className="form-group">
                  <Label>Category</Label>
                  <select name="empCategoryId" className="form-input" defaultValue={d.empCategoryId || ''}>
                    <option value="">Select Category</option>
                    {empCategories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label>Hiring Source</Label>
                  <input type="text" name="hiringSource" className="form-input" defaultValue={d.hiringSource || ''} />
                </div>
                <div className="form-group">
                  <Label>Experience (Years)</Label>
                  <select name="expYears" className="form-input" defaultValue={d.expYears || 0}>
                    {Array.from({ length: 81 }, (_, i) => <option key={i} value={i}>{i} Years</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label>Experience (Months)</Label>
                  <select name="expMonths" className="form-input" defaultValue={d.expMonths || 0}>
                    {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{i} Months</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label>Qualification</Label>
                  <input type="text" name="qualification" className="form-input" defaultValue={d.qualification || ''} />
                </div>
                <div className="form-group">
                  <Label>Reporting To</Label>
                  <select name="reportingTo" className="form-input" defaultValue={d.reportingTo || ''}>
                    <option value="">Select Employee</option>
                    {allEmployees.map(e => <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.empId})</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* === PERSONAL DETAILS === */}
          <div className={styles.formCard}>
            <div className={styles.sectionHeader}><Heart size={18} /> Personal Details</div>
            <div className={styles.sectionBody}>
              <div className={styles.formGrid}>
                <div className="form-group">
                  <Label>Father Name</Label>
                  <input type="text" name="fatherName" className="form-input" defaultValue={d.fatherName || ''} />
                </div>
                <div className="form-group">
                  <Label>Aadhaar Number</Label>
                  <input type="text" name="aadhaar" className={`form-input ${errClass('aadhaar')}`} defaultValue={d.aadhaar || ''} maxLength={12} placeholder="12 digit number" onBlur={handleBlur} />
                  {errors.aadhaar && touched.aadhaar && <div className={styles.errorText}>{errors.aadhaar}</div>}
                </div>
                <div className="form-group">
                  <Label>PAN Number</Label>
                  <input type="text" name="pan" className={`form-input ${errClass('pan')}`} defaultValue={d.pan || ''} maxLength={10} placeholder="ABCDE1234F" style={{ textTransform: 'uppercase' }} onBlur={handleBlur} />
                  {errors.pan && touched.pan && <div className={styles.errorText}>{errors.pan}</div>}
                </div>
                <div className="form-group">
                  <Label>Passport Number</Label>
                  <input type="text" name="passport" className="form-input" defaultValue={d.passport || ''} />
                </div>
                <div className="form-group">
                  <Label>PF Number</Label>
                  <input type="text" name="pfNumber" className="form-input" defaultValue={d.pfNumber || ''} />
                </div>
                <div className="form-group">
                  <Label>ESIC Number</Label>
                  <input type="text" name="esicNumber" className="form-input" defaultValue={d.esicNumber || ''} />
                </div>
                <div className="form-group">
                  <Label>Date of Birth</Label>
                  <input type="date" name="dob" className="form-input" defaultValue={d.dob?.slice(0, 10) || ''} />
                </div>
                <div className="form-group">
                  <Label>Blood Group</Label>
                  <select name="bloodGroup" className="form-input" defaultValue={d.bloodGroup || ''}>
                    <option value="">Select Blood Group</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <Label>Gender</Label>
                  <select name="gender" className="form-input" defaultValue={d.gender || ''}>
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <Label>Marital Status</Label>
                  <select name="maritalStatus" className="form-input" defaultValue={d.maritalStatus || ''}>
                    <option value="">Select Status</option>
                    <option value="Single">Single</option><option value="Married">Married</option>
                    <option value="Divorced">Divorced</option><option value="Widowed">Widowed</option>
                  </select>
                </div>
                <div className="form-group">
                  <Label>Religion</Label>
                  <input type="text" name="religion" className="form-input" defaultValue={d.religion || ''} />
                </div>
                <div className="form-group">
                  <Label>Caste</Label>
                  <input type="text" name="caste" className="form-input" defaultValue={d.caste || ''} />
                </div>
                <div className="form-group">
                  <Label>Personal Category</Label>
                  <input type="text" name="personalCategory" className="form-input" defaultValue={d.personalCategory || ''} />
                </div>
              </div>
            </div>
          </div>

          {/* === CONTACT & ADDRESS === */}
          <div className={styles.formCard}>
            <div className={styles.sectionHeader}><Phone size={18} /> Contact & Address</div>
            <div className={styles.sectionBody}>
              <div className={styles.formGrid}>
                <div className="form-group">
                  <Label>Secondary Email</Label>
                  <input type="email" name="secondaryEmail" className="form-input" defaultValue={d.secondaryEmail || ''} />
                </div>
                <div className="form-group">
                  <Label>Secondary Contact</Label>
                  <input type="text" name="secondaryContact" className="form-input" defaultValue={d.secondaryContact || ''} />
                </div>
                <div className="form-group">
                  <Label>Scholar Link</Label>
                  <input type="text" name="scholarLink" className="form-input" defaultValue={d.scholarLink || ''} />
                </div>
                <div className="form-group">
                  <Label>LinkedIn Link</Label>
                  <input type="text" name="linkedinLink" className="form-input" defaultValue={d.linkedinLink || ''} />
                </div>
              </div>
              <hr className={styles.divider} style={{ margin: '20px 0' }} />
              <div className={styles.formGrid}>
                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                  <Label>Address Line 1</Label>
                  <input type="text" name="address1" className="form-input" defaultValue={d.address?.address1 || ''} />
                </div>
                <div className="form-group">
                  <Label>Address Line 2</Label>
                  <input type="text" name="address2" className="form-input" defaultValue={d.address?.address2 || ''} />
                </div>
                <div className="form-group">
                  <Label>Country</Label>
                  <input type="text" name="country" className="form-input" defaultValue={d.address?.country || 'India'} />
                </div>
                <div className="form-group">
                  <Label>State</Label>
                  <input type="text" name="state" className="form-input" defaultValue={d.address?.state || ''} />
                </div>
                <div className="form-group">
                  <Label>City</Label>
                  <input type="text" name="city" className="form-input" defaultValue={d.address?.city || ''} />
                </div>
                <div className="form-group">
                  <Label>Pin Code</Label>
                  <input type="text" name="pincode" className="form-input" defaultValue={d.address?.pincode || ''} />
                </div>
              </div>
            </div>
          </div>

          {/* === BANK DETAILS === */}
          <div className={styles.formCard}>
            <div className={styles.sectionHeader}><Landmark size={18} /> Bank Details</div>
            <div className={styles.sectionBody}>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', padding: '4px', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)', width: 'fit-content' }}>
                <button type="button" className="btn btn-sm"
                  style={bankType === 'primary' ? { background: 'var(--color-surface)', color: 'var(--color-primary-600)', boxShadow: 'var(--shadow-sm)' } : { background: 'transparent', color: 'var(--text-secondary)' }}
                  onClick={() => setBankType('primary')}>Primary Account</button>
                <button type="button" className="btn btn-sm"
                  style={bankType === 'secondary' ? { background: 'var(--color-surface)', color: 'var(--color-primary-600)', boxShadow: 'var(--shadow-sm)' } : { background: 'transparent', color: 'var(--text-secondary)' }}
                  onClick={() => setBankType('secondary')}>Secondary Account</button>
              </div>
              <div className={styles.formGrid2}>
                <div className="form-group">
                  <Label>Account Type</Label>
                  <select className="form-input" value={bankDetails[bankType].accountType} onChange={(e) => handleBankChange('accountType', e.target.value)}>
                    <option value="">Select Type</option>
                    <option value="Savings">Savings</option><option value="Current">Current</option>
                  </select>
                </div>
                <div className="form-group">
                  <Label>Account Number</Label>
                  <input type="text" className="form-input" value={bankDetails[bankType].accountNo} onChange={(e) => handleBankChange('accountNo', e.target.value)} />
                </div>
                <div className="form-group">
                  <Label>Bank Name</Label>
                  <input type="text" className="form-input" value={bankDetails[bankType].bankName} onChange={(e) => handleBankChange('bankName', e.target.value)} />
                </div>
                <div className="form-group">
                  <Label>IFSC Code</Label>
                  <input type="text" className="form-input" value={bankDetails[bankType].ifsc} onChange={(e) => handleBankChange('ifsc', e.target.value)} />
                </div>
              </div>
              <p className="text-muted text-xs" style={{ marginTop: '12px' }}>
                * You are editing the <strong>{bankType}</strong> account details. Switch above to manage the other account.
              </p>
            </div>
          </div>

          {/* === SUBMIT === */}
          <div className={styles.formCard}>
            <div className={styles.formFooter}>
              <button type="button" className="btn btn-secondary" onClick={() => navigate(isEdit ? `/employees/${id}` : '/employees')}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={creating || updating || (!canSubmit && !isEdit)}
                style={(!canSubmit && !isEdit) ? { opacity: 0.5, cursor: 'not-allowed' } : {}}>
                {(creating || updating) ? <span className="spinner" /> : isEdit ? 'Update Employee' : 'Add Employee'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
