import { useEffect, useState } from "react";
import { Box, Button, Flex, Input, SimpleGrid, Table } from "@chakra-ui/react";
import { useAuth } from "react-oidc-context";
import { usernameFromUser } from "@/auth/cognito";
import { apiRequest, errorMessage } from "@/api/client";
import { peekCache, putCache } from "@/api/cache";

const brand = "#c2410c";
const brandSoft = "#ffedd5";
const brandLine = "#fed7aa";
const pageBg = "#f7f3f0";
const warn = "#b42318";

const fieldStyle = {
  width: "100%",
  padding: "0.4rem 0.5rem",
  borderRadius: "6px",
  border: "1px solid " + brandLine,
  background: "white",
  fontSize: "13px",
  outline: "none",
};

const headerCell = {
  textAlign: "left",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#4b5563",
  padding: "0.7rem 0.65rem",
  borderBottom: "1px solid " + brandLine,
  whiteSpace: "nowrap",
};

const bodyCell = {
  padding: "0.65rem",
  borderBottom: "1px solid " + brandLine,
  verticalAlign: "middle",
  fontSize: "14px",
};

export default function BudgetManager() {
  const auth = useAuth();
  const username = usernameFromUser(auth.user);
  const cacheKey = "budget:" + username;
  const cached = peekCache(cacheKey);

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const todayMonth = String(now.getMonth() + 1).padStart(2, "0");
  const todayDay = String(now.getDate()).padStart(2, "0");
  const today = now.getFullYear() + "-" + todayMonth + "-" + todayDay;

  const [categories, setCategories] = useState(
    cached === undefined ? [] : cached.categories,
  );
  const [expenses, setExpenses] = useState(
    cached === undefined ? [] : cached.expenses,
  );
  const [loading, setLoading] = useState(cached === undefined);
  const [ready, setReady] = useState(cached !== undefined);
  const [errorText, setErrorText] = useState("");
  const [categoryDraft, setCategoryDraft] = useState({ name: "", budget: "" });
  const [expenseDraft, setExpenseDraft] = useState({
    amount: "",
    categoryId: "",
    date: today,
    note: "",
  });
  const [editingId, setEditingId] = useState("");
  const [editingField, setEditingField] = useState("");
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await apiRequest("/budget", {}, "Could not load budget");
        if (cancelled) {
          return;
        }

        const nextCategories = [];
        const nextExpenses = [];
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length; i++) {
            const item = data[i];
            if (item.type === "category") {
              let budget = 0;
              const budgetNumber = Number(item.budget);
              if (Number.isFinite(budgetNumber)) {
                budget = budgetNumber;
              }
              let sort = 0;
              const sortNumber = Number(item.sort);
              if (Number.isFinite(sortNumber)) {
                sort = sortNumber;
              }
              nextCategories.push({
                id: String(item.itemId),
                name: item.name === undefined || item.name === null ? "" : String(item.name),
                budget: budget,
                sort: sort,
              });
            } else if (item.type === "expense") {
              let amount = 0;
              const amountNumber = Number(item.amount);
              if (Number.isFinite(amountNumber)) {
                amount = amountNumber;
              }
              nextExpenses.push({
                id: String(item.itemId),
                categoryId:
                  item.categoryId === undefined || item.categoryId === null
                    ? ""
                    : String(item.categoryId),
                amount: amount,
                date:
                  item.date === undefined || item.date === null
                    ? ""
                    : String(item.date),
                note:
                  item.note === undefined || item.note === null
                    ? ""
                    : String(item.note),
              });
            }
          }
        }

        nextCategories.sort(function (a, b) {
          if (a.sort !== b.sort) {
            return a.sort - b.sort;
          }
          return b.id.localeCompare(a.id, undefined, { numeric: true });
        });
        nextExpenses.sort(function (a, b) {
          if (a.date !== b.date) {
            return b.date.localeCompare(a.date);
          }
          return b.id.localeCompare(a.id, undefined, { numeric: true });
        });

        setCategories(nextCategories);
        setExpenses(nextExpenses);
        setReady(true);
        setLoading(false);
      } catch (err) {
        if (cancelled === false) {
          setLoading(false);
          setErrorText(errorMessage(err, "Could not load budget"));
        }
      }
    }

    load();
    return function () {
      cancelled = true;
    };
  }, [username]);

  useEffect(() => {
    if (ready) {
      putCache(cacheKey, { categories: categories, expenses: expenses });
    }
  }, [categories, expenses, cacheKey, ready]);

  useEffect(() => {
    if (expenseDraft.categoryId !== "") {
      return;
    }
    if (categories.length === 0) {
      return;
    }
    setExpenseDraft({
      amount: expenseDraft.amount,
      categoryId: categories[0].id,
      date: expenseDraft.date,
      note: expenseDraft.note,
    });
  }, [categories, expenseDraft.categoryId]);

  function money(value) {
    const amount = Number(value);
    const safe = Number.isFinite(amount) ? amount : 0;
    return (
      "$" +
      safe.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })
    );
  }

  function categoryName(categoryId) {
    for (let i = 0; i < categories.length; i++) {
      if (categories[i].id === categoryId) {
        return categories[i].name;
      }
    }
    return "Removed category";
  }

  async function addCategory() {
    const name = categoryDraft.name.trim();
    if (name === "") {
      return;
    }

    const budgetNumber = Number(categoryDraft.budget);
    let budget = 0;
    if (Number.isFinite(budgetNumber)) {
      budget = budgetNumber;
    }
    if (budget < 0) {
      setErrorText("Budget must be zero or more");
      return;
    }

    const category = {
      id: "cat-" + Date.now(),
      name: name,
      budget: budget,
      sort: 0,
    };
    const previous = categories;
    setCategories([category].concat(categories));
    setCategoryDraft({ name: "", budget: "" });

    try {
      await apiRequest(
        "/budget/categories",
        {
          method: "POST",
          body: JSON.stringify({
            itemId: category.id,
            name: category.name,
            budget: category.budget,
          }),
        },
        "Could not create category",
      );
      setErrorText("");
    } catch (err) {
      setCategories(previous);
      setErrorText(errorMessage(err, "Could not create category"));
    }
  }

  async function deleteCategory(id) {
    const previous = categories;
    const next = [];
    for (let i = 0; i < categories.length; i++) {
      if (categories[i].id !== id) {
        next.push(categories[i]);
      }
    }
    setCategories(next);

    try {
      await apiRequest(
        "/budget/categories/" + encodeURIComponent(id),
        { method: "DELETE" },
        "Could not delete category",
      );
      setErrorText("");
    } catch (err) {
      setCategories(previous);
      setErrorText(errorMessage(err, "Could not delete category"));
    }
  }

  async function commitCategoryEdit(id, field, rawValue) {
    if (id === "") {
      return;
    }

    let category = null;
    for (let i = 0; i < categories.length; i++) {
      if (categories[i].id === id) {
        category = categories[i];
      }
    }
    if (category === null) {
      return;
    }

    const next = {
      id: category.id,
      name: category.name,
      budget: category.budget,
      sort: category.sort,
    };

    if (field === "name") {
      const name = rawValue.trim();
      if (name === "") {
        return;
      }
      next.name = name;
    } else if (field === "budget") {
      const budget = Number(rawValue);
      if (Number.isFinite(budget) === false || budget < 0) {
        setErrorText("Budget must be zero or more");
        return;
      }
      next.budget = budget;
    }

    const previous = categories;
    const updated = [];
    for (let i = 0; i < categories.length; i++) {
      if (categories[i].id === id) {
        updated.push(next);
      } else {
        updated.push(categories[i]);
      }
    }
    setCategories(updated);

    try {
      await apiRequest(
        "/budget/categories/" + encodeURIComponent(next.id),
        {
          method: "PATCH",
          body: JSON.stringify({
            name: next.name,
            budget: next.budget,
          }),
        },
        "Could not update category",
      );
      setErrorText("");
    } catch (err) {
      setCategories(previous);
      setErrorText(errorMessage(err, "Could not update category"));
    }
  }

  function startEdit(category, field) {
    setEditingId(category.id);
    setEditingField(field);
    setEditValue(String(category[field]));
  }

  function finishEdit() {
    const id = editingId;
    const field = editingField;
    const value = editValue;
    setEditingId("");
    setEditingField("");
    setEditValue("");
    commitCategoryEdit(id, field, value);
  }

  function cancelEdit() {
    setEditingId("");
    setEditingField("");
    setEditValue("");
  }

  async function addExpense() {
    const amount = Number(expenseDraft.amount);
    if (Number.isFinite(amount) === false || amount <= 0) {
      setErrorText("Enter an amount greater than zero");
      return;
    }
    if (expenseDraft.categoryId === "") {
      setErrorText("Add a category first");
      return;
    }

    let date = expenseDraft.date.trim();
    if (date === "") {
      date = today;
    }

    const expense = {
      id: "exp-" + Date.now(),
      categoryId: expenseDraft.categoryId,
      amount: Math.round(amount * 100) / 100,
      date: date,
      note: expenseDraft.note.trim(),
    };
    const previous = expenses;
    setExpenses([expense].concat(expenses));
    setExpenseDraft({
      amount: "",
      categoryId: expenseDraft.categoryId,
      date: today,
      note: "",
    });

    try {
      await apiRequest(
        "/budget/expenses",
        {
          method: "POST",
          body: JSON.stringify({
            itemId: expense.id,
            categoryId: expense.categoryId,
            amount: expense.amount,
            date: expense.date,
            note: expense.note,
          }),
        },
        "Could not create expense",
      );
      setErrorText("");
    } catch (err) {
      setExpenses(previous);
      setErrorText(errorMessage(err, "Could not create expense"));
    }
  }

  async function deleteExpense(id) {
    const previous = expenses;
    const next = [];
    for (let i = 0; i < expenses.length; i++) {
      if (expenses[i].id !== id) {
        next.push(expenses[i]);
      }
    }
    setExpenses(next);

    try {
      await apiRequest(
        "/budget/expenses/" + encodeURIComponent(id),
        { method: "DELETE" },
        "Could not delete expense",
      );
      setErrorText("");
    } catch (err) {
      setExpenses(previous);
      setErrorText(errorMessage(err, "Could not delete expense"));
    }
  }

  const spentMap = {};
  for (let i = 0; i < expenses.length; i++) {
    const expense = expenses[i];
    const key = expense.categoryId;
    const current = Number(spentMap[key]);
    if (Number.isFinite(current)) {
      spentMap[key] = current + expense.amount;
    } else {
      spentMap[key] = expense.amount;
    }
  }

  let semesterBudget = 0;
  for (let i = 0; i < categories.length; i++) {
    semesterBudget = semesterBudget + categories[i].budget;
  }

  let semesterSpent = 0;
  for (let i = 0; i < expenses.length; i++) {
    semesterSpent = semesterSpent + expenses[i].amount;
  }

  const remaining = semesterBudget - semesterSpent;

  const weekDay = now.getDay();
  let mondayOffset = 1 - weekDay;
  if (weekDay === 0) {
    mondayOffset = -6;
  }
  const weekStart = new Date(now);
  weekStart.setDate(weekStart.getDate() + mondayOffset);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);

  const weekStartMonth = String(weekStart.getMonth() + 1).padStart(2, "0");
  const weekStartDay = String(weekStart.getDate()).padStart(2, "0");
  const weekStartKey =
    weekStart.getFullYear() + "-" + weekStartMonth + "-" + weekStartDay;
  const weekEndMonth = String(weekEnd.getMonth() + 1).padStart(2, "0");
  const weekEndDay = String(weekEnd.getDate()).padStart(2, "0");
  const weekEndKey =
    weekEnd.getFullYear() + "-" + weekEndMonth + "-" + weekEndDay;

  let thisWeek = 0;
  for (let i = 0; i < expenses.length; i++) {
    const expense = expenses[i];
    if (expense.date >= weekStartKey && expense.date <= weekEndKey) {
      thisWeek = thisWeek + expense.amount;
    }
  }

  const weekHint =
    weekStart.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }) +
    " – " +
    weekEnd.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });

  return (
    <Box background={pageBg}>
      {errorText !== "" && (
        <Box color={warn} fontSize="sm" marginBottom="0.75rem">
          {errorText}
        </Box>
      )}

      <Flex gap="0.75rem" wrap="wrap" marginBottom="0.9rem">
        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
          borderRadius="10px"
          padding="0.75rem 0.85rem"
        >
          <Box
            fontSize="11px"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="#6b7280"
          >
            Semester budget
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {money(semesterBudget)}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {categories.length} categories
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
          borderRadius="10px"
          padding="0.75rem 0.85rem"
        >
          <Box
            fontSize="11px"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="#6b7280"
          >
            Spent
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {money(semesterSpent)}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {expenses.length} expenses
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
          borderRadius="10px"
          padding="0.75rem 0.85rem"
        >
          <Box
            fontSize="11px"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="#6b7280"
          >
            Remaining
          </Box>
          <Box
            fontSize="xl"
            fontWeight="800"
            color={remaining < 0 ? warn : brand}
            lineHeight="1.2"
          >
            {money(remaining)}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {remaining < 0 ? "Over budget" : "Left this semester"}
          </Box>
        </Box>

        <Box
          flex="1"
          minWidth="140px"
          background="white"
          border={"1px solid " + brandLine}
          borderRadius="10px"
          padding="0.75rem 0.85rem"
        >
          <Box
            fontSize="11px"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="#6b7280"
          >
            This week
          </Box>
          <Box fontSize="xl" fontWeight="800" color={brand} lineHeight="1.2">
            {money(thisWeek)}
          </Box>
          <Box fontSize="12px" color="#6b7280">
            {weekHint}
          </Box>
        </Box>
      </Flex>

      <Box marginBottom="0.85rem">
        <Box
          fontSize="12px"
          fontWeight="700"
          letterSpacing="0.04em"
          textTransform="uppercase"
          color="#4b5563"
          marginBottom="0.55rem"
        >
          Categories
        </Box>

        {categories.length === 0 ? (
          <Box
            background="white"
            border={"1px solid " + brandLine}
            borderRadius="10px"
            padding="1.1rem 1rem"
            color="#9ca3af"
            fontSize="14px"
          >
            {loading
              ? "Loading categories..."
              : "No categories yet. Try Tuition, Rent, Food, Transport, or Books."}
          </Box>
        ) : (
          <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="0.75rem">
            {categories.map(function (category) {
              const spentNumber = Number(spentMap[category.id]);
              const spent = Number.isFinite(spentNumber) ? spentNumber : 0;
              const over = spent > category.budget && category.budget > 0;
              let percent = 0;
              if (category.budget <= 0) {
                if (spent > 0) {
                  percent = 100;
                }
              } else {
                percent = Math.min(
                  100,
                  Math.round((spent / category.budget) * 100),
                );
              }
              const editingName =
                editingId === category.id && editingField === "name";
              const editingBudget =
                editingId === category.id && editingField === "budget";

              return (
                <Box
                  key={category.id}
                  background="white"
                  border={"1px solid " + brandLine}
                  borderRadius="12px"
                  padding="0.95rem 1rem"
                >
                  <Flex align="start" justify="space-between" gap="0.5rem">
                    <Box flex="1" minWidth="0">
                      {editingName ? (
                        <Input
                          style={fieldStyle}
                          value={editValue}
                          autoFocus
                          onChange={function (event) {
                            setEditValue(event.target.value);
                          }}
                          onBlur={finishEdit}
                          onKeyDown={function (event) {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              finishEdit();
                            }
                            if (event.key === "Escape") {
                              event.preventDefault();
                              cancelEdit();
                            }
                          }}
                        />
                      ) : (
                        <Box
                          fontWeight="700"
                          color="#1f2937"
                          fontSize="15px"
                          cursor="text"
                          onClick={function () {
                            startEdit(category, "name");
                          }}
                        >
                          {category.name}
                        </Box>
                      )}

                      <Box fontSize="12px" color="#6b7280" marginTop="0.25rem">
                        <Box
                          as="span"
                          color={over ? warn : brand}
                          fontWeight="700"
                          cursor="text"
                          onClick={function () {
                            startEdit(category, "budget");
                          }}
                        >
                          {money(spent)}
                        </Box>
                        {" / "}
                        {editingBudget ? (
                          <Input
                            display="inline-block"
                            width="90px"
                            style={Object.assign({}, fieldStyle, {
                              width: "90px",
                            })}
                            value={editValue}
                            autoFocus
                            onChange={function (event) {
                              setEditValue(event.target.value);
                            }}
                            onBlur={finishEdit}
                            onKeyDown={function (event) {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                finishEdit();
                              }
                              if (event.key === "Escape") {
                                event.preventDefault();
                                cancelEdit();
                              }
                            }}
                          />
                        ) : (
                          <Box
                            as="span"
                            cursor="text"
                            onClick={function () {
                              startEdit(category, "budget");
                            }}
                          >
                            {money(category.budget)}
                          </Box>
                        )}
                        {over && (
                          <Box as="span" color={warn} marginLeft="0.35rem">
                            over
                          </Box>
                        )}
                      </Box>
                    </Box>

                    <Button
                      variant="plain"
                      minWidth="auto"
                      height="auto"
                      padding="0"
                      fontSize="lg"
                      lineHeight="1"
                      color="#9ca3af"
                      aria-label={"Delete " + category.name}
                      onClick={function () {
                        deleteCategory(category.id);
                      }}
                    >
                      x
                    </Button>
                  </Flex>

                  <Box
                    marginTop="0.75rem"
                    height="8px"
                    borderRadius="999px"
                    background={brandSoft}
                    overflow="hidden"
                  >
                    <Box
                      height="100%"
                      width={percent + "%"}
                      borderRadius="999px"
                      background={over ? warn : brand}
                      transition="width 0.2s ease"
                    />
                  </Box>
                  <Box fontSize="11px" color="#6b7280" marginTop="0.35rem">
                    {percent}% used
                  </Box>
                </Box>
              );
            })}
          </SimpleGrid>
        )}
      </Box>

      <Box
        background="white"
        border={"1px solid " + brandLine}
        borderRadius="10px"
        padding="0.85rem"
        marginBottom="0.85rem"
      >
        <Box
          fontSize="12px"
          fontWeight="700"
          letterSpacing="0.04em"
          textTransform="uppercase"
          color="#4b5563"
          marginBottom="0.55rem"
        >
          Add expense
        </Box>
        <Flex gap="0.5rem" wrap="wrap" align="end">
          <Box flex="1" minWidth="140px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Amount
            </Box>
            <Input
              style={fieldStyle}
              value={expenseDraft.amount}
              placeholder="24.50"
              onChange={function (event) {
                setExpenseDraft({
                  amount: event.target.value,
                  categoryId: expenseDraft.categoryId,
                  date: expenseDraft.date,
                  note: expenseDraft.note,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addExpense();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="160px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Category
            </Box>
            <select
              style={fieldStyle}
              value={expenseDraft.categoryId}
              disabled={categories.length === 0}
              onChange={function (event) {
                setExpenseDraft({
                  amount: expenseDraft.amount,
                  categoryId: event.target.value,
                  date: expenseDraft.date,
                  note: expenseDraft.note,
                });
              }}
            >
              {categories.length === 0 ? (
                <option value="">Add a category first</option>
              ) : (
                categories.map(function (category) {
                  return (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  );
                })
              )}
            </select>
          </Box>

          <Box flex="1" minWidth="140px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Date
            </Box>
            <Input
              style={fieldStyle}
              value={expenseDraft.date}
              placeholder="YYYY-MM-DD"
              onChange={function (event) {
                setExpenseDraft({
                  amount: expenseDraft.amount,
                  categoryId: expenseDraft.categoryId,
                  date: event.target.value,
                  note: expenseDraft.note,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addExpense();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="140px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Note
            </Box>
            <Input
              style={fieldStyle}
              value={expenseDraft.note}
              placeholder="Coffee, groceries…"
              onChange={function (event) {
                setExpenseDraft({
                  amount: expenseDraft.amount,
                  categoryId: expenseDraft.categoryId,
                  date: expenseDraft.date,
                  note: event.target.value,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addExpense();
                }
              }}
            />
          </Box>

          <Button
            background={brand}
            color="white"
            borderRadius="8px"
            paddingX="1rem"
            height="34px"
            fontSize="13px"
            fontWeight="700"
            _hover={{ background: "#9a3412" }}
            onClick={addExpense}
          >
            Add expense
          </Button>
        </Flex>
      </Box>

      <Box
        background="white"
        border={"1px solid " + brandLine}
        borderRadius="10px"
        padding="0.85rem"
        marginBottom="0.85rem"
      >
        <Box
          fontSize="12px"
          fontWeight="700"
          letterSpacing="0.04em"
          textTransform="uppercase"
          color="#4b5563"
          marginBottom="0.55rem"
        >
          New category
        </Box>
        <Flex gap="0.5rem" wrap="wrap" align="end">
          <Box flex="1" minWidth="140px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Name
            </Box>
            <Input
              style={fieldStyle}
              value={categoryDraft.name}
              placeholder="Tuition, Rent, Food…"
              onChange={function (event) {
                setCategoryDraft({
                  name: event.target.value,
                  budget: categoryDraft.budget,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addCategory();
                }
              }}
            />
          </Box>

          <Box flex="1" minWidth="140px">
            <Box fontSize="11px" color="#6b7280" marginBottom="0.2rem">
              Semester budget
            </Box>
            <Input
              style={fieldStyle}
              value={categoryDraft.budget}
              placeholder="1200"
              onChange={function (event) {
                setCategoryDraft({
                  name: categoryDraft.name,
                  budget: event.target.value,
                });
              }}
              onKeyDown={function (event) {
                if (event.key === "Enter") {
                  addCategory();
                }
              }}
            />
          </Box>

          <Button
            background={brand}
            color="white"
            borderRadius="8px"
            paddingX="1rem"
            height="34px"
            fontSize="13px"
            fontWeight="700"
            _hover={{ background: "#9a3412" }}
            onClick={addCategory}
          >
            Add category
          </Button>
        </Flex>
      </Box>

      <Box
        background="white"
        border={"1px solid " + brandLine}
        borderRadius="10px"
        overflowX="auto"
      >
        <Box padding="0.85rem 0.85rem 0.35rem">
          <Box
            fontSize="12px"
            fontWeight="700"
            letterSpacing="0.04em"
            textTransform="uppercase"
            color="#4b5563"
            marginBottom="0.55rem"
          >
            Recent expenses
          </Box>
        </Box>
        <Table.Root width="100%" style={{ borderCollapse: "collapse" }}>
          <Table.Header background={brandSoft}>
            <Table.Row>
              <Table.ColumnHeader style={headerCell}>Date</Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>
                Category
              </Table.ColumnHeader>
              <Table.ColumnHeader style={headerCell}>Note</Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { textAlign: "right" })}
              >
                Amount
              </Table.ColumnHeader>
              <Table.ColumnHeader
                style={Object.assign({}, headerCell, { width: "40px" })}
              />
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {expenses.length === 0 ? (
              <Table.Row>
                <Table.Cell
                  colSpan={5}
                  style={Object.assign({}, bodyCell, {
                    textAlign: "center",
                    color: "#9ca3af",
                  })}
                >
                  {loading
                    ? "Loading expenses..."
                    : "No expenses yet. Log a purchase above."}
                </Table.Cell>
              </Table.Row>
            ) : (
              expenses.map(function (expense) {
                return (
                  <Table.Row key={expense.id}>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        color: "#4b5563",
                        whiteSpace: "nowrap",
                      })}
                    >
                      {expense.date}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        fontWeight: 600,
                        color: "#1f2937",
                      })}
                    >
                      {categoryName(expense.categoryId)}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, { color: "#4b5563" })}
                    >
                      {expense.note === "" ? "—" : expense.note}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        textAlign: "right",
                        fontWeight: 700,
                        color: brand,
                        whiteSpace: "nowrap",
                      })}
                    >
                      {money(expense.amount)}
                    </Table.Cell>
                    <Table.Cell
                      style={Object.assign({}, bodyCell, {
                        textAlign: "center",
                        width: "40px",
                      })}
                    >
                      <Button
                        variant="plain"
                        minWidth="auto"
                        height="auto"
                        padding="0"
                        fontSize="lg"
                        lineHeight="1"
                        color="#9ca3af"
                        aria-label="Delete expense"
                        onClick={function () {
                          deleteExpense(expense.id);
                        }}
                      >
                        x
                      </Button>
                    </Table.Cell>
                  </Table.Row>
                );
              })
            )}
          </Table.Body>
        </Table.Root>
      </Box>
    </Box>
  );
}
