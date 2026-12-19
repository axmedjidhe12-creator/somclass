module.exports = {
    // Every screen with classes or students needs to know the years
    year_viewRoles: ["academics.years.manage", "academics.classes.view", "students.view"],
    year_saveRoles: ["academics.years.manage"],

    class_viewRoles: ["academics.classes.view"],
    class_saveRoles: ["academics.classes.manage"],
    class_teachersRoles: ["academics.classes.manage", "academics.assignments.manage"],
    assignment_saveRoles: ["academics.assignments.manage"],

    subject_viewRoles: ["academics.subjects.manage", "academics.classes.view"],
    subject_saveRoles: ["academics.subjects.manage"],
};
